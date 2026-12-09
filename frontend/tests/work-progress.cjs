// Streamed answer progress: stages, slow notice, disconnect → reconnect by requestId, missing → retry,
// and recovery after a reload. All responses are synthetic event streams.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3090';
const plan=reply=>({agency:'합성 기관',purpose:'합성 교육 운영',shortPurpose:'교육',recipient:'',items:[{name:'성명',classification:'general',required:true,origin:'law'}],period:'3년',periodOrigin:'law',grounds:[],reply,questions:[],evidenceRefs:[],evidenceToken:'synthetic',failures:[]});
const sse=events=>({status:200,headers:{'Content-Type':'text/event-stream; charset=utf-8'},body:events.map(([event,data])=>`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')});
const gate=()=>{let open;const wait=new Promise(r=>open=r);return {wait,open};};
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const p=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/api/status',r=>r.fulfill({json:{app:'dongui',apiVersion:8,aiConfigured:true,lawConfigured:true,csrfToken:'synthetic'}}));
 const plans=[],statuses=[];let onPlan,onStatus;
 await p.route('**/api/work/plan',async r=>{const body=r.request().postDataJSON();plans.push({body,accept:r.request().headers().accept});await onPlan(r,body);});
 await p.route('**/api/work/status',async r=>{const body=r.request().postDataJSON();statuses.push(body);await onStatus(r,body);});

 // 1. Stages and an overall percentage that keeps rising; a long stage says so.
 let first=gate(),resume=gate();
 onPlan=async r=>{await first.wait;await r.fulfill(sse([['progress',{stage:'received',law:true}],['progress',{stage:'law',state:'start'}],['progress',{stage:'law',done:1,total:4}]]));};
 onStatus=async r=>{await resume.wait;await r.fulfill(sse([['progress',{stage:'draft',state:'start',law:true}],['result',plan('스트림으로 받은 첫 답변')]]));};
 await p.goto(base);await p.locator('[data-quick-create]').first().click();await p.locator('[data-quick-method="ai"]').click();
 await p.locator('[data-work-home] textarea').fill('합성 기관에서 교육 참여 신청과 출석 관리를 하고 싶습니다.');await p.locator('[data-work-home] [type=submit]').click();
 await p.locator('.work-wait').waitFor();
 assert.match(plans[0].accept,/text\/event-stream/);assert.match(plans[0].body.requestId,/^[0-9a-f-]{36}$/);
 assert.deepEqual(await p.locator('.work-gauge-steps:not(.work-gauge-fill) .work-gauge-name').allInnerTexts(),['요청 접수','초안 작성'],'stage names sit inside the gauge');assert.equal(await p.locator('.work-gauge-steps:not(.work-gauge-fill) .is-current .work-gauge-name').innerText(),'요청 접수');
 const received=Number(await p.locator('.work-gauge').getAttribute('aria-valuenow'));assert.ok(received>=0&&received<=20,'request received: '+received);
 assert.equal(await p.locator('.work-gauge-steps:not(.work-gauge-fill) .work-gauge-value').innerText(),received+'%');
 assert.equal(await p.locator('.work-wait p').count(),1,'only the gauge and one status line');
 // Updates patch the same gauge (no re-created node), so its transition runs smoothly from one value to the next.
 assert.equal(await p.evaluate(async()=>{const gauge=document.querySelector('.work-gauge');await new Promise(r=>setTimeout(r,2200));return document.querySelector('.work-gauge')===gauge&&gauge.isConnected;}),true,'the gauge element is kept between updates');
 assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('.work-gauge-fill')).transitionDuration),'1s');
 await p.locator('[data-work-reply] textarea').fill('기다리면서 적는 질문');assert.equal(await p.locator('.work-send').isDisabled(),true);
 await p.evaluate(()=>{workSession.wait.stageSince-=60000;});await p.getByText('요청 접수가 평소보다 오래 걸리고 있어요.').waitFor();
 assert.equal(await p.locator('[data-work-reply] textarea').inputValue(),'기다리면서 적는 질문','typing survives progress updates');

 // 2. The stream drops: the bubble keeps the measured law step and says it is reconnecting with the same requestId.
 first.open();
 await p.getByText('연결이 끊겼어요. 다시 연결 중입니다…').waitFor();
 assert.deepEqual(await p.locator('.work-gauge-steps:not(.work-gauge-fill) .work-gauge-name').allInnerTexts(),['요청 접수','관련 법령 조회','초안 작성']);
 assert.equal(await p.locator('.work-gauge-steps:not(.work-gauge-fill) .is-current .work-gauge-name').innerText(),'관련 법령 조회');
 assert.equal(await p.locator('.work-gauge').getAttribute('aria-valuenow'),'45');assert.equal(await p.locator('.work-gauge-steps:not(.work-gauge-fill) .work-gauge-value').innerText(),'45%');assert.equal(await p.locator('.work-gauge').getAttribute('aria-valuetext'),'관련 법령 조회 중 45%');
 // Unmeasured stages ease upward with time, never go backwards, and stop short of 100 until the answer arrives.
 assert.deepEqual(await p.evaluate(()=>{const now=Date.now(),law={law:true,stageSince:now};const search=[0,10000,60000,600000].map(t=>workPercent({...law},'law',now+t));const w={law:true,stageSince:now,peak:0};const draft=[0,15000,45000,600000].map(t=>workPercent(w,'draft',now+t));w.stageSince=now+900000;const after=workPercent(w,'draft',now+600000);return {search,draft,after};}),{search:[20,27,38,40],draft:[60,74,87,95],after:95});
 await fs.mkdir('.test-output',{recursive:true});await p.locator('.work-chat').screenshot({path:'.test-output/work-progress-reconnecting.png'});
 for(let i=0;i<50&&!statuses.length;i++)await p.waitForTimeout(100);
 assert.equal(statuses[0].requestId,plans[0].body.requestId,'reconnect asks about the same request');
 resume.open();
 await p.getByText('스트림으로 받은 첫 답변').waitFor();
 assert.equal(plans.length,1,'the request ran once');assert.equal(await p.getByText('스트림으로 받은 첫 답변').count(),1,'the result is applied once');
 assert.equal(await p.locator('[data-work-reply] textarea').inputValue(),'기다리면서 적는 질문');
 assert.equal(await p.locator('.work-send').isDisabled(),false);

 // 3. The server lost the request: say the answer did not complete, keep the message, offer a retry.
 onPlan=async r=>{await r.fulfill(sse([['progress',{stage:'received',law:false}],['progress',{stage:'draft',state:'start'}]]));};
 onStatus=async r=>{await r.fulfill(sse([['missing',{}]]));};
 await p.locator('.work-send').click();
 await p.getByRole('alert').waitFor();
 assert.match(await p.getByRole('alert').innerText(),/응답을 완료하지 못했어요/);
 assert.equal(await p.locator('.work-message.user').filter({hasText:'기다리면서 적는 질문'}).count(),1,'the sent message stays');
 const failedId=plans.at(-1).body.requestId;assert.equal(statuses.at(-1).requestId,failedId);
 onPlan=async r=>{await r.fulfill(sse([['progress',{stage:'received',law:false}],['progress',{stage:'draft',state:'start'}],['result',plan('다시 시도한 답변')]]));};
 await p.locator('[data-work-retry]').click();await p.getByText('다시 시도한 답변').waitFor();
 assert.notEqual(plans.at(-1).body.requestId,failedId,'a retry is a new request');assert.equal(await p.getByRole('alert').count(),0);

 // 4. A reload while waiting follows the same request instead of dropping it.
 onPlan=async()=>new Promise(()=>{});
 onStatus=async r=>{await r.fulfill(sse([['progress',{stage:'draft',state:'start',law:false}],['result',plan('새로고침 후 이어 받은 답변')]]));};
 await p.locator('[data-work-reply] textarea').fill('새로고침 전에 보낸 질문');await p.locator('.work-send').click();await p.locator('.work-wait').waitFor();
 const pendingId=plans.at(-1).body.requestId,planCount=plans.length;
 await p.reload();await p.getByText('새로고침 후 이어 받은 답변').waitFor();
 assert.equal(statuses.at(-1).requestId,pendingId);assert.equal(plans.length,planCount,'reload does not resend the paid request');
 assert.equal(await p.locator('.work-message.user').filter({hasText:'새로고침 전에 보낸 질문'}).count(),1);
 assert.equal(await p.getByText('새로고침 후 이어 받은 답변').count(),1);
 assert.deepEqual(errors,[]);console.log('PASS stage bar, slow notice, reconnect by requestId, missing request retry and reload recovery');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
