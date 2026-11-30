"""Build design/docs/process-map.hwpx from process-map.html using the app's HWPX template."""
import base64, json, re, sys, zipfile
from pathlib import Path
from xml.sax.saxutils import escape
from bs4 import BeautifulSoup

root = Path(sys.argv[1])
html = (root / 'design/docs/process-map.html').read_text(encoding='utf-8')
files = json.loads((root / 'design/hwpx-template.json').read_text(encoding='utf-8'))
soup = BeautifulSoup(html, 'html.parser')
txt = lambda el: re.sub(r'\s+', ' ', el.get_text('')).replace(' ,', ',').replace(' .', '.').replace('( ', '(').replace(' )', ')').strip()

# ---------- header styles ----------
h = files['Contents/header.xml']
h = h.replace('breakNonLatinWord="BREAK_WORD"', 'breakNonLatinWord="KEEP_WORD"')
char9 = re.search(r'<hh:charPr id="9".*?</hh:charPr>', h, re.S).group(0)
char0 = re.search(r'<hh:charPr id="0".*?</hh:charPr>', h, re.S).group(0)
cid = max(map(int, re.findall(r'<hh:charPr id="(\d+)"', h))) + 1
chars, C = [], {}
def addchar(name, base, height, color):
    global cid
    x = re.sub(r'id="\d+"', f'id="{cid}"', base, count=1)
    x = re.sub(r'height="\d+"', f'height="{height}"', x, count=1)
    x = re.sub(r'textColor="[^"]+"', f'textColor="{color}"', x, count=1)
    chars.append(x); C[name] = cid; cid += 1
addchar('title', char9, 2000, '#14161A')
addchar('h2', char9, 1300, '#14161A')
addchar('body', char0, 1000, '#14161A')
addchar('mute', char0, 900, '#5B636B')
addchar('cell', char0, 850, '#14161A')
addchar('cellb', char9, 850, '#14161A')
addchar('white', char9, 900, '#FFFFFF')
addchar('kpi', char9, 1800, '#14161A')
for k, col in {'hu': '#C2410C', 'ai': '#0B5D63', 'law': '#1D4ED8', 'sv': '#3F4850'}.items():
    addchar(k, char9, 850, col)
    addchar(k + 'L', char9, 1000, col)
h = re.sub(r'(<hh:charProperties itemCnt=")(\d+)', lambda m: m.group(1) + str(int(m.group(2)) + len(chars)), h)
h = h.replace('</hh:charProperties>', ''.join(chars) + '</hh:charProperties>')

bf4 = re.search(r'<hh:borderFill id="4".*?</hh:borderFill>', h, re.S).group(0)
bid = max(map(int, re.findall(r'<hh:borderFill id="(\d+)"', h))) + 1
fills, B = [], {}
def addfill(name, face, line='#B8C0C6'):
    global bid
    x = re.sub(r'id="\d+"', f'id="{bid}"', bf4, count=1).replace('#8E9EB5', line)
    x = x.replace('faceColor="#EFF4FA"', f'faceColor="{face}"')
    fills.append(x); B[name] = bid; bid += 1
for k, face in {'head': '#14161A', 'soft': '#F5F6F7', 'plain': '#FFFFFF', 'hu': '#FFF1E8', 'ai': '#E3F3F3',
                'law': '#E9EFFF', 'sv': '#F1F3F4', 'aihead': '#0B5D63'}.items():
    addfill(k, face)
h = re.sub(r'(<hh:borderFills itemCnt=")(\d+)', lambda m: m.group(1) + str(int(m.group(2)) + len(fills)), h)
h = h.replace('</hh:borderFills>', ''.join(fills) + '</hh:borderFills>')

pid = max(map(int, re.findall(r'<hh:paraPr id="(\d+)"', h))) + 1
paras, P = [], {}
for name, base, spacing in [('left', 21, 160), ('center', 20, 160), ('tleft', 21, 130), ('tcenter', 20, 130)]:
    x = re.search(rf'<hh:paraPr id="{base}".*?</hh:paraPr>', h, re.S).group(0)
    x = x.replace(f'id="{base}"', f'id="{pid}"', 1)
    x = re.sub(r'<hh:lineSpacing[^>]*/>', f'<hh:lineSpacing type="PERCENT" value="{spacing}" unit="HWPUNIT"/>', x)
    paras.append(x); P[name] = pid; pid += 1
h = re.sub(r'(<hh:paraProperties itemCnt=")(\d+)', lambda m: m.group(1) + str(int(m.group(2)) + len(paras)), h)
h = h.replace('</hh:paraProperties>', ''.join(paras) + '</hh:paraProperties>')
files['Contents/header.xml'] = h

# ---------- section builders ----------
nid = iter(range(1, 10 ** 6))
preview = []
def run(t, s): return f'<hp:run charPrIDRef="{s}"><hp:t>{escape(t)}</hp:t></hp:run>'
def para(runs, align):
    if isinstance(runs, tuple): runs = [runs]
    body = ''.join(run(t, s) for t, s in runs) or run('', C['body'])
    preview.append(''.join(t for t, _ in runs))
    return f'<hp:p id="{next(nid)}" paraPrIDRef="{align}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">{body}</hp:p>'
def blank(): return para(('', C['body']), P['left'])

W = 75600
def table(rows, widths, repeat=True):
    """rows: list of list of (paragraphs_xml, fill, colspan)."""
    total = sum(widths); widths = [w * W // total for w in widths]; widths[-1] += W - sum(widths)
    trs = []
    for r, row in enumerate(rows):
        c, cells = 0, []
        for content, fill, span in row:
            wd = sum(widths[c:c + span])
            cells.append(f'<hp:tc name="" header="{int(r == 0 and repeat)}" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="{fill}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">{content}</hp:subList><hp:cellAddr colAddr="{c}" rowAddr="{r}"/><hp:cellSpan colSpan="{span}" rowSpan="1"/><hp:cellSz width="{wd}" height="1600"/><hp:cellMargin left="425" right="425" top="340" bottom="340"/></hp:tc>')
            c += span
        trs.append('<hp:tr>' + ''.join(cells) + '</hp:tr>')
    return (f'<hp:p id="{next(nid)}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">'
            f'<hp:tbl id="{next(nid)}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="{int(repeat)}" rowCnt="{len(rows)}" colCnt="{len(widths)}" cellSpacing="0" borderFillIDRef="{B["plain"]}" noAdjust="0">'
            f'<hp:sz width="{W}" widthRelTo="ABSOLUTE" height="{1600 * len(rows)}" heightRelTo="ABSOLUTE" protect="0"/>'
            '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>'
            '<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="425" right="425" top="340" bottom="340"/>'
            + ''.join(trs) + '</hp:tbl></hp:run></hp:p>')
def cell(text, style='cell', align='tleft'): return para((text, C[style]), P[align])

out = []
# Title + lead
out.append(para(('개인정보 동의서 작성실 기술 프로세스맵', C['title']), P['left']))
out.append(para((txt(soup.select_one('.lead')), C['body']), P['left']))
out.append(blank())
kpis = [(k.b.get_text(), k.span.get_text()) for k in soup.select('.kpi')]
out.append(table([[(para((n, C['kpi']), P['tcenter']) + cell(l, 'mute', 'tcenter'), B['soft'], 1) for n, l in kpis]], [1] * len(kpis), False))
out.append(blank())

# Parse swimlane grid
grid = soup.select_one('#map').find_all('div', recursive=False)
stages = [(s.select_one('.n').get_text(), s.b.get_text(), s.select('span')[-1].get_text()) for s in grid[1:9]]
lanes = []
for i in range(9, len(grid), 9):
    lane = grid[i]
    key = lane.get('data-l')
    name = lane.find(string=True, recursive=False).strip()
    sub = lane.small.get_text() if lane.small else ''
    cards = []
    for c in grid[i + 1:i + 9]:
        cards.append([(card.strong.get_text(), txt(card).replace(card.strong.get_text(), '', 1).strip()) for card in c.select('.c')] if 'row' in c.get('class', []) else txt(c))
    lanes.append((key, name, sub, cards))

# 1. Horizontal timeline
out.append(para(('1. 단계 타임라인 (한눈에 보기)', C['h2']), P['left']))
out.append(para(('왼쪽에서 오른쪽으로 진행합니다. 각 칸 아래에 그 구간에 개입하는 주체를 표시했습니다. AI 대화는 선택 경로이며, 끝나면 1~3단계가 채워진 상태로 4단계로 이동합니다.', C['mute']), P['left']))
head, who, what = [], [], []
labels = {'hu': '사람', 'ai': 'AI', 'law': '법령 API'}
for j, (n, title, sub) in enumerate(stages):
    arrow = '  →' if j < len(stages) - 1 else ''
    head.append((para([(n + arrow, C['white'])], P['tcenter']) + para((title, C['white']), P['tcenter']), B['aihead' if n == 'AI 대화' else 'head'], 1))
    marks = [(labels[k], C[k]) for k, _, _, cards in lanes if k in labels and isinstance(cards[j], list)]
    runs = []
    for m in marks: runs += [('● ' + m[0] + '  ', m[1])]
    who.append((para(runs or [('코드만', C['mute'])], P['tcenter']), B['soft'], 1))
    what.append((cell(sub, 'cell', 'tcenter'), B['plain'], 1))
out.append(table([head, who, what], [1] * len(stages), False))
out.append(blank())

# 2. Detail swimlane (stages as rows)
out.append(para(('2. 단계별 상세 (주체별 레인)', C['h2']), P['left']))
out.append(para(('행은 단계, 열은 주체입니다. 칸 안의 굵은 글씨가 하는 일이고, 그 아래에 사용하는 파일·패키지·API를 적었습니다.', C['mute']), P['left']))
hdr = [(cell('구간', 'white', 'tcenter'), B['head'], 1)]
for key, name, sub, _ in lanes:
    hdr.append((para((name, C['white']), P['tcenter']) + para((sub, C['white']), P['tcenter']), B['head'], 1))
rows = [hdr]
for j, (n, title, sub) in enumerate(stages):
    row = [(para((n, C['cellb']), P['tleft']) + para((title, C['cellb']), P['tleft']) + cell(sub, 'mute'), B['soft'], 1)]
    for key, name, _, cards in lanes:
        c = cards[j]
        if isinstance(c, list):
            xml = ''.join(para((t, C[key]), P['tleft']) + cell(b) for t, b in c)
            row.append((xml, B[key], 1))
        else:
            row.append((cell(c if c != '—' else '—', 'mute'), B['plain'], 1))
    rows.append(row)
out.append(table(rows, [11, 17, 18, 18, 18, 18]))
out.append(blank())

# 3. Roles
flow = soup.select('.flow > div')
out.append(para((txt(soup.select('.sec h2')[0]), C['h2']), P['left']))
out.append(table([[(para((d.b.get_text(), C[d['class'][0]]), P['tleft']) + cell(txt(d).replace(d.b.get_text(), '', 1).strip()), B[d['class'][0]], 1) for d in flow]], [1, 1, 1], False))
out.append(blank())

# 4+. Tables and lists from the lower sections
def html_table(tbl, widths):
    rows = [[(cell(txt(th), 'white'), B['head'], 1) for th in tbl.select('thead th')]]
    for tr in tbl.select('tbody tr'):
        rows.append([(cell(txt(td)), B['plain'], 1) for td in tr.find_all('td')])
    return table(rows, widths)
def html_list(ul):
    rows = [[(cell(li.b.get_text(), 'cellb'), B['soft'], 1), (cell(txt(li).replace(li.b.get_text(), '', 1).strip()), B['plain'], 1)] for li in ul.select('li')]
    return table(rows, [1, 3], False)
n = 3
for band in soup.select('.band.sec')[1:3]:
    for block in band.select('.grid2 > div'):
        n += 1
        out.append(para((f'{n}. ' + block.h2.get_text(), C['h2']), P['left']))
        t = block.select_one('table'); ul = block.select_one('ul')
        if t is not None:
            out.append(html_table(t, [3, 3, 1.4, 3] if len(t.select('thead th')) == 4 else [2, 4, 2]))
        else:
            out.append(html_list(ul))
        out.append(blank())
out.append(para((txt(soup.select_one('footer')), C['mute']), P['left']))

sec = files['Contents/section0.xml']
sec = sec.replace('landscape="WIDELY"', 'landscape="NARROWLY"')
sec = re.sub(r'<hp:margin[^>]*/>', '<hp:margin header="2835" footer="2835" gutter="0" left="4252" right="4252" top="4252" bottom="3402"/>', sec)
sec = sec.replace('</hp:ctrl>', '</hp:ctrl><hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar=""/></hp:ctrl>', 1)
sec = sec.replace('horzsize="42520"', f'horzsize="{84186 - 8504}"')
sec = sec.replace('</hs:sec>', ''.join(out) + '</hs:sec>')
files['Contents/section0.xml'] = sec
files['Contents/content.hpf'] = files['Contents/content.hpf'].replace('CONSENTTITLE', '개인정보 동의서 작성실 기술 프로세스맵')
files['Preview/PrvText.txt'] = '\r\n'.join(preview)[:1024]

dest = root / 'design/docs/process-map.hwpx'
with zipfile.ZipFile(dest, 'w') as z:
    z.writestr(zipfile.ZipInfo('mimetype'), files['mimetype'], compress_type=zipfile.ZIP_STORED)
    for name, value in files.items():
        if name == 'mimetype': continue
        data = base64.b64decode(value['base64']) if isinstance(value, dict) else value.encode('utf-8')
        z.writestr(name, data, compress_type=zipfile.ZIP_DEFLATED)
print(dest, dest.stat().st_size, 'stages', len(stages), 'lanes', [l[0] for l in lanes])
