"""Streamed work plans on the local server: stages, heartbeat-free completion, requestId recovery (synthetic work)."""
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import server
from backend import work_assistant


def events(raw):
    rows = []
    for block in raw.decode().split('\n\n'):
        if block.strip():
            fields = dict(line.split(': ', 1) for line in block.splitlines())
            rows.append((fields['event'], json.loads(fields['data'])))
    return rows


class WorkStreamTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = server.make_server(port=0)
        cls.thread = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f'http://127.0.0.1:{cls.srv.server_port}'

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.thread.join()

    def setUp(self):
        self.srv.searches = []

    def post(self, path, data, stream=True):
        headers = {'Content-Type': 'application/json', 'X-CSRF-Token': self.srv.csrf}
        if stream:
            headers['Accept'] = 'text/event-stream'
        req = urllib.request.Request(self.base + path, data=json.dumps(data).encode(), headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status, r.headers.get('Content-Type'), r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get('Content-Type'), e.read()

    def fake_plan(self, release=None):
        calls = []
        def plan(data, api):
            calls.append(data)
            work_assistant.progress(api, {'stage': 'received', 'law': True})
            work_assistant.progress(api, {'stage': 'law', 'state': 'start'})
            work_assistant.progress(api, {'stage': 'law', 'done': 1, 'total': 4})
            if release:
                release.wait(10)
            work_assistant.progress(api, {'stage': 'draft', 'state': 'start'})
            return {'items': [], 'questions': [], 'reply': '합성 결과'}
        return calls, plan

    def test_stream_reports_stages_then_result_and_never_reruns_a_request(self):
        calls, plan = self.fake_plan()
        rid = '00000000-0000-4000-8000-000000000001'
        with patch.object(work_assistant, 'work_plan', plan):
            status, kind, raw = self.post('/api/work/plan', {'business': '합성 업무', 'requestId': rid})
            self.assertEqual(status, 200)
            self.assertIn('text/event-stream', kind)
            rows = events(raw)
            self.assertEqual(rows[-1], ('result', {'items': [], 'questions': [], 'reply': '합성 결과'}))
            stages = [d for e, d in rows if e == 'progress']
            # Progress is sent as the latest snapshot; quick intermediate steps may be merged.
            self.assertTrue(stages[-1]['law'])
            self.assertEqual(stages[-1]['stage'], 'draft')
            self.assertNotIn('requestId', calls[0], 'the request id is not part of the work input')
            # The same id again (a retry after a dropped connection) returns the stored result without new work.
            again = events(self.post('/api/work/plan', {'business': '합성 업무', 'requestId': rid})[2])
            status_rows = events(self.post('/api/work/status', {'requestId': rid})[2])
        self.assertEqual(len(calls), 1)
        self.assertEqual(again[-1][0], 'result')
        self.assertEqual([e for e, _ in status_rows], ['progress', 'result'])

    def test_reconnect_follows_a_running_request(self):
        release = threading.Event()
        calls, plan = self.fake_plan(release)
        rid = '00000000-0000-4000-8000-000000000002'
        with patch.object(work_assistant, 'work_plan', plan):
            first = threading.Thread(target=self.post, args=('/api/work/plan', {'business': '합성 업무', 'requestId': rid}))
            first.start()
            for _ in range(100):
                if calls:
                    break
                time.sleep(.05)
            threading.Timer(.3, release.set).start()
            rows = events(self.post('/api/work/status', {'requestId': rid})[2])
            first.join(10)
        self.assertEqual(len(calls), 1)
        self.assertEqual(rows[0][0], 'progress')
        self.assertEqual(rows[-1][0], 'result')

    def test_unknown_request_missing_and_errors_reported(self):
        self.assertEqual(events(self.post('/api/work/status', {'requestId': '00000000-0000-4000-8000-0000000000ff'})[2]), [('missing', {})])
        self.assertEqual(self.post('/api/work/status', {'requestId': 'bad'})[0], 400)
        def failing(data, api):
            raise server.ApiError('합성 일시 오류', 502)
        with patch.object(work_assistant, 'work_plan', failing):
            rows = events(self.post('/api/work/plan', {'business': '합성', 'requestId': '00000000-0000-4000-8000-000000000003'})[2])
        self.assertEqual(rows[-1], ('error', {'error': '합성 일시 오류', 'status': 502}))
        # The worker slot is released after a failure.
        self.assertEqual(self.srv.workers._value, 2)

    def test_heartbeat_marks_a_live_connection_while_waiting(self):
        release = threading.Event()
        calls, plan = self.fake_plan(release)
        with patch.object(server, 'WORK_HEARTBEAT', .2), patch.object(work_assistant, 'work_plan', plan):
            threading.Timer(.7, release.set).start()
            rows = events(self.post('/api/work/plan', {'business': '합성 업무', 'requestId': '00000000-0000-4000-8000-000000000004'})[2])
        self.assertIn('heartbeat', [e for e, _ in rows])
        self.assertEqual(rows[-1][0], 'result')

    def test_finished_record_is_dropped_after_retention(self):
        self.assertEqual(server.WORK_JOB_TTL, 180, 'finished requests are kept 3 minutes')
        calls, plan = self.fake_plan()
        rid = '00000000-0000-4000-8000-000000000005'
        with patch.object(server, 'WORK_JOB_TTL', .3), patch.object(work_assistant, 'work_plan', plan):
            self.assertEqual(events(self.post('/api/work/plan', {'business': '합성', 'requestId': rid})[2])[-1][0], 'result')
            self.assertEqual(events(self.post('/api/work/status', {'requestId': rid})[2])[-1][0], 'result')
            time.sleep(.5)
            self.assertEqual(events(self.post('/api/work/status', {'requestId': rid})[2]), [('missing', {})])


if __name__ == '__main__':
    unittest.main()
