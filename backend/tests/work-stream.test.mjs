// Streamed work plans: stage events, requestId recovery and single execution (synthetic work only).
import test from 'node:test';import assert from 'node:assert/strict';
import {workPlan} from '../cloudflare/assistant.mjs';
import {jobKey,jobTtl,memoryJob,startJob,streamJob,validRequestId} from '../cloudflare/work-jobs.mjs';
import worker from '../cloudflare/worker.mjs';

const source='[합성] 성명과 연락처를 기록하고 5년 동안 보존한다.';
const input={business:'합성 기관의 기록 업무',messages:[{role:'user',content:'합성 기관에서 기록을 작성합니다.'}]};
const answer={agency:'합성 기관',purpose:'합성 기록 작성',shortPurpose:'기록 작성',items:[{name:'성명',sourceId:'S0',quote:source,required:true}],period:{value:'5년',sourceId:'S0',quote:source},questions:[],reply:'합성 검토'};
const fake=events=>({env:{OPENROUTER_API_KEY:'synthetic-assistant',LAW_API_OC:'synthetic-oc'},progress:e=>events.push(structuredClone(e)),async research(){return {};},async discover(){return {candidates:[{law:'합성법',article:'10',basisCode:'statutory',type:'collect'}]};},async verify(ref){return {...ref,verified:true,pipaVerified:true,cite:'합성법 제10조',articleExcerpt:source,excerpt:source};},async ai(_p,data){return data.sources?structuredClone(answer):{verdict:'possible'};},async reviewEvidence(_p,items){return {review:{items:items.map(i=>({...i,verdict:'possible'}))}};}});
const parse=text=>text.split('\n\n').filter(Boolean).map(block=>({event:block.match(/^event: (.+)$/m)[1],data:JSON.parse(block.match(/^data: (.+)$/m)[1])}));
const ctx=()=>{const tasks=[];return {tasks,waitUntil:p=>tasks.push(p)};};
const errorBody=e=>({error:e.message,status:e.status||500});

test('work plan reports received, law lookup with counts, then drafting, in order',async()=>{
 const events=[];await workPlan(fake(events),input);
 assert.deepEqual(events[0],{stage:'received',law:true});
 assert.deepEqual(events[1],{stage:'law',state:'start'});
 const counts=events.filter(e=>e.stage==='law'&&Number.isFinite(e.total));
 assert.ok(counts.length>=2&&counts.every(e=>e.done<=e.total));
 const end=events.findIndex(e=>e.stage==='law'&&e.state==='end'),draft=events.findIndex(e=>e.stage==='draft'&&e.state==='start');
 assert.ok(end>1&&draft>end,'law lookup ends before drafting starts');
});

test('consent-only work skips the law lookup stage',async()=>{
 const events=[];const api=fake(events);api.discover=async()=>{throw new Error('must not search');};
 await workPlan(api,{business:'합성 경품 추첨 이벤트 참가 신청',messages:[{role:'user',content:'경품 추첨 이벤트 참가자 응모를 받습니다.'}]}).catch(()=>{});
 if(events.length){assert.deepEqual(events[0],{stage:'received',law:false});assert.equal(events.some(e=>e.stage==='law'),false);}
});

test('a job streams progress and its result; the same requestId never runs twice',async()=>{
 const key=await jobKey('csrf','00000000-0000-4000-8000-000000000001');let runs=0,release;
 const c=ctx(),run=async emit=>{runs++;emit({stage:'received',law:true});emit({stage:'law',done:1,total:4});await new Promise(r=>release=r);emit({stage:'draft',state:'start'});return {items:[],questions:[]};};
 const job=startJob({key,origin:'https://synthetic.test',ctx:c,run,errorBody});
 assert.equal(startJob({key,origin:'https://synthetic.test',ctx:c,run,errorBody}),job);assert.equal(memoryJob(key),job);
 const first=streamJob(job,{}),second=streamJob(job,{});
 assert.match(first.headers.get('Content-Type'),/text\/event-stream/);
 release();await Promise.all(c.tasks);
 for(const response of [first,second]){const events=parse(await response.text());assert.equal(events.at(-1).event,'result');assert.ok(events.some(e=>e.event==='progress'&&e.data.stage==='law'&&e.data.total===4));assert.equal(events.some(e=>e.event==='heartbeat'),false);}
 assert.equal(runs,1);
 const replay=parse(await streamJob(job,{}).text());assert.deepEqual(replay.map(e=>e.event),['progress','result'],'a finished request returns only its result');
});

test('a failed job reports an error event; unknown requests are reported missing',async()=>{
 const key=await jobKey('csrf','00000000-0000-4000-8000-000000000002'),c=ctx();
 const job=startJob({key,origin:'https://synthetic.test',ctx:c,errorBody,run:async()=>{const e=new Error('합성 일시 오류');e.status=502;throw e;}});
 await Promise.all(c.tasks);const events=parse(await streamJob(job,{}).text());
 assert.deepEqual(events.at(-1),{event:'error',data:{error:'합성 일시 오류',status:502}});
 assert.equal(validRequestId('not-an-id'),false);
 const env={LAW_API_OC:'synthetic',OPENROUTER_API_KEY:'synthetic',API_LIMITER:{limit:async()=>({success:true})},AI_LIMITER:{limit:async()=>({success:false})}};
 const base='https://synthetic.test',status=await worker.fetch(new Request(base+'/api/status'),env),data=await status.json(),cookie=status.headers.get('set-cookie').split(';')[0];
 const req=body=>new Request(base+'/api/work/status',{method:'POST',headers:{Cookie:cookie,'X-CSRF-Token':data.csrfToken,Origin:base,'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify(body)});
 const missing=await worker.fetch(req({requestId:'00000000-0000-4000-8000-0000000000ff'}),env);
 assert.equal(missing.status,200,'status checks do not count against the AI limit');assert.deepEqual(parse(await missing.text()).map(e=>e.event),['missing']);
 assert.equal((await worker.fetch(req({requestId:'bad'}),env)).status,400);
});

test('records are kept 3 minutes after a request ends, and a running request is never dropped early',async()=>{
 assert.equal(jobTtl,180000);
 const key=await jobKey('csrf','00000000-0000-4000-8000-000000000003'),c=ctx();let release;
 const job=startJob({key,origin:'https://synthetic.test',ctx:c,errorBody,run:()=>new Promise(r=>release=r)});
 job.expires=Date.now()-1;assert.equal(memoryJob(key),job,'running jobs stay until their deadline');
 release({items:[],questions:[]});await Promise.all(c.tasks);
 assert.ok(job.expires-Date.now()<=jobTtl&&job.expires-Date.now()>jobTtl-5000);
 job.expires=Date.now()-1;assert.equal(memoryJob(key),null,'finished records are dropped after 3 minutes');
});
