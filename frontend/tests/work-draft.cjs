const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/api/work/plan',r=>r.fulfill({json:{agency:'합성 기관',purpose:'강사료 지급',items:[],period:'',grounds:[],questions:[],failures:[],checkedAt:Date.now(),suggestedItems:[{name:'성명',required:true,classification:'general'},{name:'계좌번호',classification:'general'},{name:'주민등록번호',classification:'rnn'}],suggestedPeriod:'5년',suggestionReason:'기관 기준 확인 필요'}}));await p.goto(process.env.TEST_BASE_URL||'http://127.0.0.1:3069');await p.locator('[data-quick-create]').first().click();await p.locator('[data-quick-method=\"ai\"]').click();await p.locator('[data-work-home] textarea').fill('공공기관의 강사료 지급 업무입니다.');await p.locator('[data-work-home] button[type=submit]').click();const reply=p.locator('.work-message.assistant').last();await reply.getByText('개인정보 항목: 성명, 계좌번호').waitFor();
 assert.ok(await p.getByText('AI는 틀릴 수 있습니다.',{exact:true}).isVisible());
 // The draft shows the suggested items and period; the resident number is never added on its own.
 assert.match(await reply.innerText(),/보유 및 이용기간: 5년/);assert.doesNotMatch(await reply.innerText(),/주민등록번호/);
 await p.locator('[data-work-continue]').click();await p.locator('[data-work-finish]').click();
 assert.equal(await p.locator('[data-auto-fields]').count(),0);
 await p.locator('[data-go="1"]').first().click();
 assert.deepEqual(await p.locator('[data-item-menu]').allTextContents().then(xs=>xs.map(x=>x.replace('⌄','').trim())),['성명','계좌번호']);
 // The draft stays editable in step 1.
 const period=p.locator('[data-path="groups.collect.period"]');assert.equal(await period.inputValue(),'5년');await period.fill('지급 종료 후 3년');assert.equal(await p.evaluate(()=>state.groups.collect.period),'지급 종료 후 3년');
 assert.deepEqual(errors,[]);console.log('PASS visible AI disclaimer, editable draft defaults, resident-number guard and transfer to document');}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
