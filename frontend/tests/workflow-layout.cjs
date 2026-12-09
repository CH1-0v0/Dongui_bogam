const {chromium}=require('playwright');const assert=require('node:assert/strict');const rules=require('../law-basis.js').rules;
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3008';
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/privacy/classify',r=>r.fulfill({json:{items:r.request().postDataJSON().items.map(i=>({...i,verdict:'high',included:['건강']}))}}));
 const start=async()=>{/* Start like a new tab: the previous test's draft is kept in this tab for 24 hours. */await page.evaluate(()=>{try{state=newDraft();finalDocument=null;workSession=null;sessionStorage.clear();}catch{}}).catch(()=>{});await page.goto(base);await page.locator('[data-quick-create]').click();await page.locator('[data-quick-method=\"template\"]').click();await page.locator('[name=template]').selectOption('1');await page.locator('.quick-create-form [type=submit]').click();await require('./educational-fixture.cjs')(page);await page.evaluate(v=>{state.agency=v;},'시험 기관');
  // Template items start required; this layout test checks reordering from all-optional items.
  await page.evaluate(()=>{for(const i of state.groups.collect.items)if(i.required&&!rnn(i.name))changeRequired(i,false);render();});};
 const names=()=>page.locator('[data-item-menu]').allTextContents().then(xs=>xs.map(x=>x.replace('⌄','').trim()));
 const row=name=>page.locator('.item-row').filter({has:page.locator('[data-item-menu]').filter({hasText:new RegExp('^'+name+'\\s*⌄$')})});
 await start();for(const name of ['주소','이메일 주소']){await page.locator('[data-add=collect]').click();await page.locator('[data-item-preset]').last().selectOption(name);}
 await row('성명').locator('[data-required]').check();await row('주소').locator('[data-required]').check();assert.deepEqual(await names(),['성명','주소','휴대전화번호','이메일 주소']);
 await row('성명').locator('[data-required]').uncheck();assert.deepEqual(await names(),['주소','성명','휴대전화번호','이메일 주소']);
 await row('휴대전화번호').locator('[data-required]').check();assert.deepEqual(await names(),['주소','휴대전화번호','성명','이메일 주소']);
 await row('휴대전화번호').locator('[data-drag-item]').dragTo(row('주소'),{targetPosition:{x:10,y:2}});assert.deepEqual(await names(),['휴대전화번호','주소','성명','이메일 주소']);
 assert.equal(await page.locator('[data-move]').count(),0);
 await page.locator('[data-item-menu]').first().click();const menu=page.locator('.item-options:not([hidden])');assert.ok(await menu.evaluate(e=>e.scrollHeight>e.clientHeight&&e.clientHeight<=180));
 await menu.locator('[data-value=custom]').click();await page.locator('[data-name]').fill('상담메모');
 const geometry=await page.locator('.manual-input-line').evaluate(e=>{const a=e.querySelector('input').getBoundingClientRect(),b=e.querySelector('[data-item-menu]').getBoundingClientRect();return {a:a.top,b:b.top,width:b.width,left:a.left,right:b.right}});assert.ok(Math.abs(geometry.a-geometry.b)<1);assert.ok(geometry.width<=230);assert.ok(geometry.left>=geometry.right);
 await page.locator('[data-enable=provide]').check();for(const [key,text] of [['recipient','시험 수신기관'],['purpose','시험 제공 목적'],['period','종료 시까지']])await page.locator(`[data-path="groups.provide.${key}"]`).fill(text);await page.locator('[data-item-preset]').last().selectOption('성명');await page.locator('[data-outside]').check();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const manualRow=page.locator('.item-row').filter({has:page.locator('[data-name]')});await manualRow.locator('[data-item-menu]').click();const popup=page.locator('.item-options:not([hidden])');const box=await popup.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=844);await page.keyboard.press('Escape');
 await page.screenshot({path:'.test-output/entry-mobile.png',fullPage:true});await page.setViewportSize({width:1280,height:1000});
 await page.locator('[data-next]').click();await page.locator('.classification-section').first().waitFor();assert.equal(await page.locator('.classification-section').count(),4);assert.equal(await page.locator('.class-item small,.class-item .required-switch,.tabs').count(),0);
 // Desktop keeps all five lanes in one row with rounded kind containers and black headings.
 for(const width of [1280,1024]){
  await page.setViewportSize({width,height:1000});
  const lanes=await page.locator('[data-class-group=collect] .class-card').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().top));assert.equal(new Set(lanes).size,1);
  const boxes=await page.locator('[data-class-group=collect] .class-box').evaluateAll(ns=>ns.map(n=>({radius:getComputedStyle(n).borderRadius,overflow:getComputedStyle(n).overflow})));
  assert.equal(boxes.length,3);assert.ok(boxes.every(b=>b.radius==='12px'&&b.overflow==='hidden'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }
 await page.setViewportSize({width:1280,height:1000});
 const headingStyle=await page.locator('.class-box-title').first().evaluate(n=>({bg:getComputedStyle(n).backgroundColor,color:getComputedStyle(n).color}));assert.deepEqual(headingStyle,{bg:'rgb(23, 23, 23)',color:'rgb(255, 255, 255)'});
 const deleteStyle=await page.locator('.class-item .danger').first().evaluate(n=>({bg:getComputedStyle(n).backgroundColor,color:getComputedStyle(n).color,height:n.getBoundingClientRect().height}));assert.equal(deleteStyle.bg,'rgb(255, 255, 255)');assert.equal(deleteStyle.color,'rgb(200, 33, 57)');assert.equal(deleteStyle.height,36);
 const rowHeight=await page.locator('.class-item').first().evaluate(n=>n.getBoundingClientRect().height);assert.ok(rowHeight>=56&&rowHeight<=57,'single-line rows retain original height: '+rowHeight);
 const item=page.locator('[data-class-group=collect] .class-item').filter({hasText:'상담메모'});
 await item.locator('[data-drag-item]').dragTo(page.locator('[data-drop-group=collect][data-drop-category=optional]'));
 assert.equal(await page.locator('[data-drop-group=collect][data-drop-category=optional] .class-item').filter({hasText:'상담메모'}).count(),1);
 await item.locator('[data-drag-item]').dragTo(page.locator('[data-drop-group=provide][data-drop-category=general]'));
 assert.equal(await page.locator('[data-drop-group=collect][data-drop-category=optional] .class-item').filter({hasText:'상담메모'}).count(),1);
 await item.locator('[data-drag-item]').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('[data-drop-group=collect][data-drop-category^=sensitive] .class-item').filter({hasText:'상담메모'}).count(),1);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});
 await item.locator('[data-drag-item]').scrollIntoViewIfNeeded();const from=await item.locator('[data-drag-item]').boundingBox(),to=await page.locator('[data-drop-group=collect][data-drop-category=optional]').boundingBox();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from.x+from.width/2,y:from.y+from.height/2}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:to.x+to.width/2,y:to.y+12}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await page.locator('[data-drop-group=collect][data-drop-category=optional] .class-item').filter({hasText:'상담메모'}).count(),1);await cdp.detach();
 await page.locator('[data-class-group=collect]').screenshot({path:'.test-output/classification-black-headers.png'});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1280,height:1000});
 await page.screenshot({path:'.test-output/all-classification-groups.png',fullPage:true});await item.locator('[data-delete]').click();assert.equal(await page.locator('.class-item').filter({hasText:'상담메모'}).count(),0);console.log('PASS bounded picker, single-line custom input, boundary sorting and same-group pointer/keyboard drag');
 await page.locator('[data-next]').click();await page.locator('.law-search-panel').waitFor();await page.locator('[data-next]').click();assert.match(await page.locator('.doc-category[data-document-category^="provide"] h3').innerText(),/목적 외 제3자 제공/);
 await start();await page.locator('[data-bulk-required=collect][value=required]').click();await page.locator('[data-next]').click();await page.locator('[data-next]').click();
 const proof=()=>{const r=rules.contract,pipa={law:'개인정보 보호법',article:r.article,paragraph:r.paragraph,clause:r.clause,cite:r.pipa,excerpt:'테스트 근거'};return {...pipa,pipa,pipaVerified:true,verified:true,supportVerified:true};};
 for(const path of ['basis','apply'])await page.route('**/api/law/'+path,r=>r.fulfill({json:proof()}));
 await page.locator('[data-add-ground]').click();await page.locator('[data-basis-code]').selectOption('contract');await page.waitForFunction(()=>!document.querySelector('[data-basis-code]').disabled);await page.locator('[data-scope-all]').check();await page.locator('[data-adopt-ground]').click();await page.locator('[data-adopt-ground]').waitFor({state:'detached'});await page.locator('[data-next]').click();
 assert.equal(await page.locator('[data-chat],[data-path="!chat"]').count(),0);assert.equal(await page.locator('[data-finish]').count(),1);assert.equal(await page.locator('[data-path^="refusals."]').count(),0);
 assert.equal(await page.locator('.not-applicable').innerText(),'동의를 받아 개인정보를 수집하지 않기 때문에 해당사항 없습니다.');assert.equal(await page.locator('[data-intro]').count(),0);
 assert.match(await page.locator('.doc-intro').textContent(),/동의없이 개인정보를 수집·이용합니다/);
 await page.locator('[data-finish]').last().click();assert.equal(await page.locator('.doc-choice').count(),0);assert.match(await page.locator('.doc h1').innerText(),/고지서/);
 await start();await page.locator('[data-item-preset]').first().selectOption('custom');await page.locator('[data-name]').fill('이름');await page.locator('[data-next]').click();await page.locator('.classification-section').first().waitFor();assert.match(await page.locator('[data-class-group=collect]').innerText(),/성명/);
 await page.locator('[data-go="1"]').first().click();await page.locator('[data-add=collect]').click();await page.locator('[data-next]').click();assert.ok(await page.locator('.basic-error').count()>0);assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-item-menu')),true);await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.locator('[data-next]').click();await page.locator('.classification-section').first().waitFor();
 assert.deepEqual(errors,[]);console.log('PASS notice-only settings, candidate intro, no consent-refusal inputs and single finish action');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
