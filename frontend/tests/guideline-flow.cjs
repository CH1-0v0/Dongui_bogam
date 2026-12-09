// All legal bodies below are explicitly synthetic, not live statutory quotations.
const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const rules=require('../law-basis.js').rules;
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3010';
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));let applyCount=0,lastApply;
 const basis=code=>{const r=rules[code],pipa={law:'개인정보 보호법',article:r.article,paragraph:r.paragraph,clause:r.clause,cite:r.pipa,excerpt:'[합성] '+r.pipa};return {...pipa,basisCode:code,type:'collect',pipa,pipaParagraph:{excerpt:'[합성] 항 전체'},pipaVerified:true,supportVerified:true,verified:true};};
 const actual=code=>({...basis(code),law:'법령처리검증용법',article:'10',paragraph:'1',clause:'',mst:'123',cite:'법령처리검증용법 제10조 제1항',excerpt:'[합성 테스트] 일반·민감·고유식별정보와 주민등록번호 처리 허용 여부를 검증하는 가상 조문',sourceUrl:'https://www.law.go.kr/',kind:'법률'});
 await page.route('**/api/status',r=>r.fulfill({json:{app:'dongui',apiVersion:8,aiConfigured:true,lawConfigured:true,csrfToken:'synthetic'}}));
 await page.route('**/api/law/basis',r=>r.fulfill({json:basis(r.request().postDataJSON().basisCode)}));
 await page.route('**/api/law/catalog',r=>r.fulfill({json:{laws:[{law:'법령처리검증용법',mst:'123',kind:'법률',department:'합성',effectiveDate:'20200101'}],cursor:null,hasNext:false}}));
 await page.route('**/api/law/articles',r=>r.fulfill({json:{law:'법령처리검증용법',mst:'123',articles:[{value:'10',title:'합성 허용 근거',text:'[합성] 처리 허용 조문',paragraphs:[{value:'1',text:'[합성] 일반·민감·식별·주민등록번호 처리',clauses:[]}],clauses:[]}]}}));
 await page.route('**/api/law/apply',r=>{lastApply=r.request().postDataJSON();applyCount++;return r.fulfill({json:{...actual(lastApply.basisCode),additionalGrounds:(lastApply.additionalBasisCodes||[]).map(actual)}});});
 await page.goto(base);await page.locator('[data-quick-create]').click();await page.locator('[data-quick-method=\"template\"]').click();await page.locator('[name=template]').selectOption('1');await page.locator('.quick-create-form [type=submit]').click();await require('./educational-fixture.cjs')(page);await page.evaluate(()=>{state.agency='지침 검증 기관';});await page.locator('[data-bulk-required=collect][value=required]').click();
 for(const name of ['건강정보','여권번호','주민등록번호','이메일 주소']){await page.locator('[data-add=collect]').click();await page.locator('[data-item-preset]').last().selectOption(name);}
 await page.locator('[data-next]').click();await page.locator('.classification-section').first().waitFor();await page.locator('[data-next]').click();
 const rr=page.locator('.category-items .row').filter({hasText:'주민등록번호'});assert.match(await rr.innerText(),/동의 불가/);assert.doesNotMatch(await rr.innerText(),/동의서 유지/);
 assert.equal(await page.locator('[data-next]').isDisabled(),true);assert.equal(await page.locator('.doc').count(),0);
 await page.locator('[data-add-ground]').click();assert.deepEqual(await page.locator('[data-ground-type] option').evaluateAll(nodes=>nodes.map(n=>n.value)),['collect','provide','outside']);
 for(const code of ['sensitiveLaw','uniqueLaw','residentLaw'])assert.equal(await page.locator(`[data-basis-code] option[value=${code}]`).count(),1);
 await page.locator('[data-basis-code]').selectOption('uniqueLaw');await page.waitForFunction(()=>!document.querySelector('[data-basis-code]').disabled);assert.match(await page.locator('[data-basis-code] option:checked').innerText(),/제24조/);assert.equal(await page.locator('[data-scope]').count(),1);assert.match(await page.locator('.scope-option').innerText(),/여권번호/);
 await page.locator('[data-basis-code]').selectOption('residentLaw');await page.waitForFunction(()=>!document.querySelector('[data-basis-code]').disabled);assert.match(await page.locator('[data-basis-code] option:checked').innerText(),/제24조의2/);assert.match(await page.locator('.scope-option').innerText(),/주민등록번호/);
 await page.locator('[data-basis-code]').selectOption('statutory');await page.waitForFunction(()=>!document.querySelector('[data-basis-code]').disabled);
 assert.equal(await page.locator('[data-ai-review]').innerText(),'AI 검토');
 assert.equal(await page.locator('[data-adopt-ground]').innerText(),'근거 적용');
 assert.match(await page.locator('.ai-review-panel > p').innerText(),/AI는 틀릴 수 있으므로/);
 await page.locator('[data-ai-review]').click();
 assert.equal(await page.locator('[data-law-query][aria-invalid=true]').evaluate(el=>el===document.activeElement),true);
 await page.locator('[data-law-query]').fill('검증용법');await page.locator('[data-catalog-search]').click();await page.locator('[data-catalog-law="0"]').click();
 await page.locator('[data-pick-article]').waitFor();
 await page.locator('[data-adopt-ground]').click();
 assert.equal(await page.locator('[data-pick-article][aria-invalid=true]').evaluate(el=>el===document.activeElement),true);
 assert.equal(applyCount,0);
 await page.locator('[data-pick-article]').selectOption('10');await page.locator('[data-pick-paragraph]').selectOption('1');
 assert.equal(await page.locator('.law-picker [aria-invalid=true]').count(),0);
 for(let n=0;n<5;n++)await page.locator('[data-scope]').nth(n).check();
 assert.equal(await page.locator('[data-extra-basis=residentLaw]').count(),0);assert.equal(await page.locator('[data-specific]').isVisible(),true);
 for(const code of ['sensitiveLaw','uniqueLaw'])await page.locator(`[data-extra-basis=${code}]`).check();
 await page.locator('[data-law-authority]').check();await page.locator('[data-specific]').check();assert.match(await page.locator('.review-confirmations h4').innerText(),/⑤/);
 await page.locator('[data-adopt-ground]').click();await page.locator('[data-adopt-ground]').waitFor({state:'detached'});
 assert.equal(applyCount,1);assert.equal(lastApply.items.length,5);assert.equal(lastApply.type,'collect');assert.deepEqual(lastApply.additionalBasisCodes,['sensitiveLaw','uniqueLaw','residentLaw']);assert.equal(await page.locator('.applied-law-actions [data-edit-ground]').count(),1);assert.match(await rr.innerText(),/고지사항/);
 const applied=page.locator('.applied-basis').first();
 assert.equal(await applied.locator('summary').textContent(),'적용한 근거: 법령처리검증용법 제10조 제1항');
 assert.equal(await applied.locator('p').first().isVisible(),false);
 await applied.locator('summary').click();
 assert.match(await applied.locator('p').first().innerText(),/^적용 항목: .*주민등록번호/);
 assert.equal(await applied.locator('p').nth(1).textContent(),'개인정보 보호법 제15조 제1항 제2호 (법령 근거)');
 await page.locator('.applied-law-actions [data-edit-ground]').click();assert.equal(await page.locator('[data-extra-basis]:checked').count(),2);assert.equal(await page.locator('[data-specific]').isChecked(),true);await page.locator('[data-adopt-ground]').click();await page.locator('[data-adopt-ground]').waitFor({state:'detached'});assert.equal(await page.locator('.applied-law-actions [data-edit-ground]').count(),1);
 await page.locator('[data-next]').click();assert.equal(await page.locator('[contenteditable]').count(),0);
 assert.equal(await page.locator('.notice-section .doc-notice-row').count(),1);assert.equal(await page.locator('.doc-consent').count(),1);assert.equal(await page.locator('.doc-category [data-consent-items] strong').count(),0);
 assert.equal(await page.locator('.doc-notice .doc-important').count(),4);assert.ok(await page.locator('.notice-section').evaluate(e=>e.nextElementSibling.matches('.sign')));
 assert.equal(await page.locator('.doc-notice .doc-text').filter({hasText:/^성명$/}).evaluate(e=>Boolean(e.closest('strong'))),false);
 await page.locator('[data-toggle-document-edit]').click();await page.locator('.doc-notice [data-merge-keys] [data-edit$=".purpose"]').fill('지침에 맞춘 고지 목적');await page.locator('[data-toggle-document-edit]').click();assert.equal(await page.locator('[contenteditable]').count(),0);
 assert.match(await page.locator('.doc-notice').innerText(),/지침에 맞춘 고지 목적/);assert.ok(await page.locator('.preview-edit-actions [data-finish]').count());
 await page.locator('[data-toggle-document-edit]').click();await page.locator('[data-document-field=title]').fill('작성지침 반영 검증 문서');await page.locator('[data-document-field=intro]').fill('미리보기에서 수정한 수집 안내문입니다.');await page.locator('[data-toggle-document-edit]').click();await page.locator('[data-child][value=yes]').check();for(const input of await page.locator('[data-path^="refusals."]').all())await input.fill('동의하지 않아도 기본 서비스 이용에 불이익이 없습니다.');
 await page.locator('.preview-edit-actions [data-finish]').click();await page.locator('[data-audit-kind=fields]>summary').click();assert.equal(await page.locator('.consent-audit>section').count(),1);assert.equal(await page.locator('.consent-audit input:not(:checked)').count(),0);assert.match(await page.locator('.consent-audit h3').innerText(),/일반 개인정보\(선택\)/);assert.match(await page.locator('.doc-choice').textContent(),/▶/);
 await fs.mkdir('.test-output',{recursive:true});await page.screenshot({path:'.test-output/guideline-document.png',fullPage:true});
 // Headless Chromium replaces non-ASCII download names with "download", so check the name the app sets on the link.
 await page.evaluate(()=>{const click=HTMLAnchorElement.prototype.click;window.__downloadNames=[];HTMLAnchorElement.prototype.click=function(){if(this.download)window.__downloadNames.push(this.download);return click.call(this);};});
 for(const format of ['pdf','hwpx']){const pending=page.waitForEvent('download');await page.locator(`[data-${format}]`).click();const file=await pending;assert.equal(await page.evaluate(()=>window.__downloadNames.at(-1)),`작성지침 반영 검증 문서.${format}`);await file.saveAs(`.test-output/guideline-output.${format}`);}
 await page.goto(base);await page.locator('#homeNav').click();page.once('dialog',d=>d.accept());await page.locator('[data-quick-create]').click();await page.locator('[data-quick-method=\"template\"]').click();await page.locator('[name=template]').selectOption('1');await page.locator('.quick-create-form [type=submit]').click();await require('./educational-fixture.cjs')(page);await page.evaluate(name=>{state.agency=name;},'전체 동의 검증 기관');await page.locator('[data-required]').first().check();
 // Template items start required; make the last one optional so both general sections appear.
 await page.locator('[data-item-group=collect] [data-required]').last().uncheck();
 for(const name of ['건강정보','여권번호']){await page.locator('[data-add=collect]').click();await page.locator('[data-item-preset]').last().selectOption(name);}
 for(const key of ['extra','provide','marketing']){await page.locator(`[data-enable=${key}]`).check();await page.locator(`[data-path="groups.${key}.purpose"]`).fill('구분별 시험 목적');await page.locator(`[data-path="groups.${key}.period"]`).fill('업무 종료 시까지');if(key==='provide')await page.locator('[data-path="groups.provide.recipient"]').fill('시험 수신기관');await page.locator('[data-item-preset]').last().selectOption('성명');}
 await page.locator('[data-next]').click();await page.locator('.classification-section').first().waitFor();await page.locator('[data-next]').click();await page.locator('.law-search-panel').waitFor();await page.locator('[data-next]').click();
 await page.locator('[data-child][value=no]').check();for(const input of await page.locator('[data-path^="refusals."]').all())await input.fill('동의하지 않아도 기본 서비스 이용에 불이익이 없습니다.');await page.locator('.preview-edit-actions [data-finish]').click();await page.locator('[data-audit-kind=fields]>summary').click();
 assert.equal(await page.locator('.consent-audit>section').count(),7);assert.equal(await page.locator('.consent-audit input:not(:checked)').count(),0);
 const titles=await page.locator('.consent-audit h3').allTextContents();for(const label of ['일반 개인정보(필수)','일반 개인정보(선택)','민감정보','고유식별정보','목적 외 이용','제3자 제공','마케팅'])assert.ok(titles.some(title=>title.includes(label)),label);
 assert.match(await page.locator('.consent-audit').innerText(),/제공받는 자의 이용 목적/);console.log('PASS per-section mandatory fields and independent consent checks cover all seven consent categories');
 assert.deepEqual(errors,[]);console.log('PASS context-wide bundle, 23/24/24-2 permissions, RRN exclusion, separate grouped notice, opt-in editing, final audit and titled exports');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
