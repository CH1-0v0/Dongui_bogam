"""Validate frontend/tests/final-layout.cjs exports, including both HWPX line-spacing branches."""
import zipfile,xml.etree.ElementTree as ET
from pathlib import Path
ns={'h':'http://www.hancom.co.kr/hwpml/2011/head','p':'http://www.hancom.co.kr/hwpml/2011/paragraph'}
with zipfile.ZipFile('.test-output/final-layout.hwpx') as z:
    head=ET.fromstring(z.read('Contents/header.xml'));body=ET.fromstring(z.read('Contents/section0.xml'))
# The notice box is a one-cell frame around body text; only data tables use the 130% table spacing.
frames={id(t) for t in body.iter(f'{{{ns["p"]}}}tbl') if t.get('rowCnt')=='1' and t.get('colCnt')=='1'}
framed={id(p) for t in body.iter(f'{{{ns["p"]}}}tbl') if id(t) in frames for p in t.iter(f'{{{ns["p"]}}}p')}
for paragraph in body.findall('.//p:tc//p:p',ns):
    if id(paragraph) in framed: continue
    prop=head.find(f'.//h:paraPr[@id="{paragraph.get("paraPrIDRef")}"]',ns)
    spacings=prop.findall('.//h:lineSpacing',ns)
    assert spacings and all(s.get('type')=='PERCENT' and s.get('value')=='130' for s in spacings)
props=head.find('.//h:paraProperties',ns);assert int(props.get('itemCnt'))==len(props)
text=lambda n:''.join(n.itertext())
for table in body.findall('.//p:tbl',ns):
    cells=table.findall('p:tr/p:tc',ns)
    if not cells: continue
    if text(cells[0]).strip()=='구분':
        width=int(table.find('p:sz',ns).get('width'))
        assert int(cells[0].find('p:cellSz',ns).get('width'))<width*.09
        if len(cells)==4:
            assert int(cells[2].find('p:cellSz',ns).get('width'))>width*.32
    if table.get('borderFillIDRef')=='3' and table.get('colCnt')=='1':
        margin=table.find('p:inMargin',ns)
        assert int(margin.get('top'))>=400 and int(margin.get('bottom'))>=400
assert all(p.get('breakNonLatinWord')=='KEEP_WORD' for p in head.findall('.//h:breakSetting',ns))
children=list(body)
normalized=lambda n:''.join(text(n).split())
date=next(i for i,p in enumerate(children) if normalized(p)=='년월일')
assert not text(children[date+1]).strip()
assert not text(children[date-1]).strip() and not text(children[date-2]).strip()
agency=next(i for i,p in enumerate(children) if normalized(p)=='최종서식검증기관귀중')
assert not text(children[agency-1]).strip() and not text(children[agency-2]).strip()
assert '거부할 경우,' not in text(body)
print('PASS HWPX narrow classification column, generous vertical margins, word wrapping and extra date/agency spacing')

questions=[p for p in body.findall('.//p:p',ns) if '▶' in text(p) and '동의하십니까?' in text(p) and p.find('.//p:tbl',ns) is None]
assert len(questions)==7,len(questions)
assert all(text(q).startswith('▶ ') for q in questions)
for name in ['목적 외 이용','목적 외 제3자 제공','홍보 또는 마케팅 관련']:
    assert sum(name in text(q) for q in questions)==1
assert all('수집 목적 외 제공' not in text(q) for q in questions)
styles={s.get('id'):s for s in head.findall('.//h:charPr',ns)}
marketing=next(p for p in body.findall('.//p:p',ns) if text(p).startswith('제공하신 연락처'))
assert styles[marketing.find('p:run',ns).get('charPrIDRef')].get('height')=='1000'
print('PASS every HWPX table paragraph has 130% in case/default, seven scoped choices, leading space and normal-size marketing notice')
try:
    import pdf_inspect
except ImportError:
    print('SKIP PDF page/text checks: pdfplumber unavailable')
else:
    pdf=pdf_inspect.open_pdf('.test-output/final-layout.pdf');pages=pdf.pages;assert len(pages)>=2
    # The title box spans the content width (page width minus two 56.7pt margins) inside the top margin.
    assert any(d.rect.width>480 and d.rect.y0<80 for d in pdf_inspect.drawings(pages[0]))
    all_text=''.join(''.join(pdf_inspect.page_text(p).split()) for p in pages)
    assert all_text.count('동의하십니까?')==7
    assert '목적외이용에동의하십니까?' in all_text and '목적외제3자제공에동의하십니까?' in all_text
    assert '[선택]홍보또는마케팅관련개인정보의수집·이용에동의하십니까?' in all_text
    assert '[필수]일반개인정보의수집·이용에동의하십니까?' in all_text
    assert '[선택]일반개인정보의수집·이용에동의하십니까?' in all_text
    for index, page in enumerate(pages):
        numbers = pdf_inspect.search(page, f'{index+1} / {len(pages)}')
        assert len(numbers) == 1
        assert numbers[0].y0 > page.height - 15*72/25.4
        assert abs((numbers[0].x0+numbers[0].x1)/2-page.width/2)<1
        # Main table and consent box rectangles use the same half-point stroke/color.
        boxes=[d for d in pdf_inspect.drawings(page) if d.kind=='s' and abs(d.width-.5)<.01]
        assert boxes
        assert all(abs(d.color[0]-.56)<.01 for d in boxes)
    assert '목적외제3자제공' in all_text
    pdf_inspect.render(pages[0],'.test-output/final-pdf-first.png',zoom=1.2)
    pdf.close()
    print('PASS A4 multi-page PDF retains all seven scope-specific choices and combined general table')

assert '동의서' in text(children[0]) and children[0].find('.//p:secPr',ns) is not None
for prop in head.findall('.//h:paraPr',ns):
    if any(m.get('value')=='-1151' for m in prop.findall('.//{http://www.hancom.co.kr/hwpml/2011/core}intent')):
        assert all(m.get('value')=='0' for m in prop.findall('.//{http://www.hancom.co.kr/hwpml/2011/core}left'))
for table in body.findall('.//p:tbl',ns):
    if table.get('colCnt')!='2': continue
    for row in table.findall('p:tr',ns):
        cells=row.findall('p:tc',ns)
        if len(cells)!=2 or '□ 동의' not in text(cells[1]): continue
        prop=head.find(f'.//h:paraPr[@id="{cells[1].find(".//p:p",ns).get("paraPrIDRef")}"]',ns)
        assert prop.find('h:align',ns).get('horizontal')=='CENTER'
        assert cells[1].find('p:subList',ns).get('vertAlign')=='CENTER'
assert '홍보 또는 마케팅 관련 개인정보(선택)' in text(body)
assert any(text(q)=='▶ [선택] 홍보 또는 마케팅 관련 개인정보의 수집·이용에 동의하십니까?' for q in questions)
print('PASS HWPX title starts immediately, refusal notes have no left margin, consent cells centered, exact marketing text')

last_data_width=None
for table in body.findall('.//p:tbl',ns):
    cells=table.findall('p:tr/p:tc',ns)
    if not cells: continue
    columns=int(table.get('colCnt'))
    if columns>=3:
        last_data_width=int(cells[columns-1].find('p:cellSz',ns).get('width'))
    elif columns==2 and '□ 동의' in text(cells[1]):
        assert int(cells[1].find('p:cellSz',ns).get('width'))==last_data_width
print('PASS HWPX consent divider aligns with the preceding retention column')

guardian=next(p for p in body.findall('.//p:p',ns) if text(p)=='만 14세 미만 아동의 법정대리인 동의')
for run in guardian.findall('p:run',ns):
    prop=head.find(f'.//h:charPr[@id="{run.get("charPrIDRef")}"]',ns)
    assert prop.find('h:bold',ns) is not None
    assert prop.get('height')=='1000' and prop.get('textColor')=='#000000'
for table in body.findall('.//p:tbl',ns):
    cells=table.findall('p:tr/p:tc',ns)
    if table.get('colCnt')=='2' and len(cells)>=2 and '□ 동의' in text(cells[1]):
        assert all(c.find('p:cellSz',ns).get('height')=='2083' for c in cells)
        assert int(table.find('p:sz',ns).get('height'))==2083*int(table.get('rowCnt'))
print('PASS guardian heading is black bold at body size; consent rows gain approximately 1mm')
