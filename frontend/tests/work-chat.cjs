// Browser interview integration with isolated, synthetic plan responses.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3055';
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/api/status',r=>r.fulfill({json:{app:'dongui',apiVersion:8,aiConfigured:true,lawConfigured:true,csrfToken:'synthetic'}}));const requests=[];
 await p.route('**/api/work/plan',r=>{const d=r.request().postDataJSON();requests.push(d);const providing=d.type==='provide';return r.fulfill({json:{agency:'합성 업무 기관',purpose:providing?'협력 기관 교육 운영':'합성 교육 참여 및 운영',shortPurpose:'교육 운영',recipient:providing?'합성 제공 기관':'',items:[{name:'성명',classification:'general',required:true,origin:'law'}],period:'3년',periodOrigin:'law',grounds:[],reply:'공식 원문을 바탕으로 합성 항목과 기간을 정리했습니다.',questions:[],evidenceRefs:[],evidenceToken:'synthetic',failures:[]}});});
 await p.goto(base);await p.locator('[data-quick-create]').first().click();await p.locator('[data-quick-method=\"ai\"]').click();await p.locator('[data-work-home] textarea').fill('합성 기관에서 교육 참여 신청과 출석 관리를 하고 싶습니다.');await p.locator('[data-work-home] [type=submit]').click();await p.locator('[data-work-continue]').waitFor();assert.match(await p.locator('.work-summary').textContent(),/성명/);assert.match(await p.locator('.work-summary').innerText(),/3년/);
 for(const width of [1440,768,390,320]){
  await p.setViewportSize({width,height:1000});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const send=await p.locator('[data-work-reply] [type=submit]').boundingBox();
  const actions=await p.locator('[data-work-reply] .actions').boundingBox();
  assert.ok(Math.abs(send.x+send.width-actions.x-actions.width)<1,'send aligns to the right at '+width);
 }
 await p.setViewportSize({width:1440,height:1000});await fs.mkdir('.test-output',{recursive:true});await p.screenshot({path:'.test-output/work-chat.png',fullPage:true});
 assert.equal(await p.locator('[data-work-continue]').innerText(),'이 내용으로 동의서 만들기');
 const divider=p.locator('.work-manual-divider + .work-manual');
 assert.equal(await divider.count(),1);
 assert.equal(await p.locator('.work-manual-divider').isVisible(),true);
 const manual=p.locator('.work-manual');await manual.locator('summary').click();
 assert.match(await manual.locator('summary').innerText(),/닫기/);
 const manualActions=await manual.locator('.work-manual-actions').boundingBox();
 const recheck=await manual.locator('[data-work-recheck]').boundingBox();
 assert.ok(Math.abs(recheck.x+recheck.width-manualActions.x-manualActions.width)<1);
 await manual.locator('[data-work-close-manual]').click();
 assert.equal(await manual.evaluate(el=>el.open),false);
 const bubbleColors=await p.locator('.work-message').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.classList.contains('user')?'user':'assistant',getComputedStyle(node).backgroundColor])));
 assert.notEqual(bubbleColors.user,bubbleColors.assistant);
 await p.evaluate(()=>{workSession.plan.checkedAt=Date.now()-360000;});
 await p.locator('[data-work-reply] textarea').fill('수정사항 없습니다.');
 await p.locator('[data-work-continue]').click();
 assert.equal(requests.length,1,'accepting the existing proposal skips legal research');
 assert.equal(await p.locator('.work-wait').count(),0);
 assert.equal(await p.locator('.work-next .actions button').last().getAttribute('data-work-finish'),'');const finalBox=await p.locator('[data-work-finish]').boundingBox(),nextActions=await p.locator('.work-next .actions').boundingBox();assert.ok(Math.abs(finalBox.x+finalBox.width-nextActions.x-nextActions.width)<2);await p.locator('[data-work-extra=provide]').click();
 await p.getByRole('button',{name:'제3자 제공 추가하지 않기'}).click();
 assert.equal(await p.locator('[data-work-finish]').innerText(),'이 내용으로 동의서 만들기');
 assert.equal(requests.length,1);
 for(const [branch,reply] of [['provide','제3자 제공은 없는 것 같아요.'],['outside','잘못 눌렀어요.'],['extra','없는 것 같습니다.']]){
  await p.locator(`[data-work-extra=${branch}]`).click();
  await p.locator('[data-work-reply] textarea').fill(reply);
  await p.locator('[data-work-reply] [type=submit]').click();
  assert.equal(await p.locator('[data-work-finish]').isVisible(),true);
  assert.equal(requests.length,1,'Cancelling a branch must not request legal research');
 }
 await p.locator('[data-work-extra=provide]').click();await p.locator('[data-work-reply] textarea').fill('합성 제공 기관에 교육 운영을 위해 성명을 제공합니다.');await p.locator('[data-work-reply] [type=submit]').click();await p.locator('[data-work-continue]').waitFor();assert.equal(requests[1].type,'provide');await p.locator('[data-work-continue]').click();await p.locator('[data-work-finish]').click();assert.equal(requests.length,2,'finalizing the unchanged proposal skips legal research');
 await p.locator('[data-path=agency]').waitFor();assert.equal(await p.locator('[aria-current=step] .stepnum').innerText(),'04');assert.equal(await p.locator('[data-path=agency]').inputValue(),'합성 업무 기관');assert.equal(await p.locator('[data-auto-fields]').count(),0);assert.ok((await p.locator('.doc h1').textContent()).length<65);assert.ok((await p.locator('.doc-intro').textContent()).length>20);
 await p.locator('[data-go="1"]').first().click();assert.equal(await p.locator('[data-enable=provide]').isChecked(),true);assert.equal(await p.locator('[data-path="groups.provide.recipient"]').inputValue(),'합성 제공 기관');assert.equal(await p.locator('[data-path="groups.collect.period"]').inputValue(),'3년');
 await p.goto(base);await p.locator('[data-start]').first().click();assert.equal(await p.locator('[aria-current=step] .stepnum').innerText(),'01');assert.equal(await p.locator('.work-chat').count(),0);
 // Existing manual route gets real values, rather than placeholder-only candidates.
 await p.evaluate(v=>{state.agency=v;},'기본 문구 시험 기관');await p.locator('[data-path="groups.collect.purpose"]').fill('교육 참여 신청 접수 및 운영 안내와 출석 관리');await p.locator('[data-path="groups.collect.period"]').fill('교육 종료까지');await p.locator('[data-item-preset]').first().selectOption('성명');await p.locator('[data-required]').first().check();await p.locator('[data-add=collect]').click();await p.locator('[data-item-preset]').last().selectOption('휴대전화번호');await p.locator('[data-next]').click();await p.locator('[data-next]').click();await p.locator('[data-next]').click();
 assert.equal(await p.locator('[data-path=agency]').inputValue(),'기본 문구 시험 기관');assert.match(await p.locator('.doc h1').textContent(),/교육 참여/);assert.doesNotMatch(await p.locator('.doc h1').textContent(),/출석 관리/);assert.match(await p.locator('.doc-intro').textContent(),/기본 문구 시험 기관/);
 const optional=p.locator('[data-path="refusals.consent:collect:general:선택"]');assert.equal(await optional.inputValue(),'동의하지 않아도 불이익이 없습니다.');assert.match(await p.locator('[data-consent-section="consent.collect.general.선택"]').innerText(),/동의를 거부할 수 있습니다\. 동의하지 않아도 불이익이 없습니다\./);assert.match(await p.locator('[data-consent-section="consent.collect.general.필수"]').innerText(),/서비스를 받을 수 없습니다/);await optional.fill('추가 안내를 받을 수 없습니다.');assert.match(await p.locator('[data-consent-section="consent.collect.general.선택"]').innerText(),/동의를 거부할 수 있습니다\. 동의하지 않는 경우 추가 안내를 받을 수 없습니다/);
 await p.locator('[data-toggle-document-edit]').click();await p.locator('[data-document-field=title]').fill('직접 수정한 제목');await p.locator('[data-document-field=intro]').fill('직접 수정한 안내문');await p.locator('[data-document-field="refusals.consent.collect.general.선택"]').fill('미리보기에서 바꾼 불이익');assert.equal(await optional.inputValue(),'미리보기에서 바꾼 불이익');await p.locator('[data-toggle-document-edit]').click();await p.locator('[data-go="3"]').first().click();await p.locator('[data-next]').click();assert.equal(await p.locator('.doc h1').textContent(),'직접 수정한 제목');assert.equal(await p.locator('.doc-intro').textContent(),'직접 수정한 안내문');await p.goto(base);await p.unroute('**/api/work/plan');await p.route('**/api/work/plan',r=>r.fulfill({json:{agency:'미확인 시험 기관',purpose:'합성 신청 업무',shortPurpose:'신청',items:[],period:'',grounds:[],questions:['항목과 보유기간을 선택 입력해 주세요.'],failures:[]}}));await p.locator('[data-quick-create]').first().click();await p.locator('[data-quick-method=\"ai\"]').click();await p.locator('[data-work-home] textarea').fill('신청 업무를 위한 문서를 만들려고 합니다.');await p.locator('[data-work-home] [type=submit]').click();await p.locator('[data-work-continue]').click();await p.locator('[data-work-finish]').click();assert.equal(await p.locator('[data-finish]').first().isDisabled(),true);await p.locator('[data-work-items=collect]').fill('성명');await p.locator('[data-work-items=collect]').press('Tab');await p.locator('[data-path="groups.collect.period"]').fill('신청 종료까지');assert.equal(await p.locator('[data-finish]').first().isDisabled(),false);assert.deepEqual(errors,[]);console.log('PASS chat, provider follow-up, direct step 4, legacy route, editable defaults and optional refusal text');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
