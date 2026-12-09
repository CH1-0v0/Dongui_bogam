// 이용 안내 is one page (not a dialog): linked table of contents, all manual figures load, reference links at the bottom,
// a reload keeps it, and leaving it drops #guide from the address.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3090';
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const p=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base);assert.equal(await p.locator('dialog#guide').count(),0,'no guide dialog');
 await p.locator('#guideNav').click();await p.locator('.guide-page').waitFor();
 assert.equal(await p.locator('h1').innerText(),'이용 안내');assert.equal(await p.locator('#guideNav[aria-current]').count(),1);
 assert.equal(await p.evaluate(()=>location.hash),'#guide');
 const toc=await p.locator('.guide-toc a').evaluateAll(a=>a.map(x=>[x.textContent.trim(),x.getAttribute('href')]));
 assert.deepEqual(toc.map(t=>t[1]),['#guide-ai','#guide-quick','#guide-write','#guide-final','#guide-refs']);
 for(const [,href] of toc)assert.equal(await p.locator(href).count(),1,'target exists: '+href);
 await p.locator('.guide-toc a[href="#guide-final"] .guide-toc-desc').click({position:{x:400,y:8}});
 assert.ok(Math.abs(await p.evaluate(()=>document.getElementById('guide-final').getBoundingClientRect().top))<40,'clicking the box (its description) jumps to section 04');
 // The right column holds a sticky side navigation that follows the reader.
 assert.equal(await p.locator('.guide-side').isVisible(),true);
 await p.waitForFunction(()=>document.querySelector('.guide-side [aria-current]')?.dataset.guideSide==='guide-final');
 await p.locator('.guide-side a[data-guide-side="guide-quick"]').click();
 assert.ok(Math.abs(await p.evaluate(()=>document.getElementById('guide-quick').getBoundingClientRect().top))<40,'side link jumps');
 await p.waitForFunction(()=>document.querySelector('.guide-side [aria-current]')?.dataset.guideSide==='guide-quick');
 assert.ok(await p.locator('.guide-side').evaluate(n=>n.getBoundingClientRect().top)>=0,'stays in view while scrolling');
 // 맨 위로 works from anywhere in its row, like the other entries; ↑ 목차로 is bold (underline kept).
 const top=await p.locator('.guide-side-top a').evaluate(a=>{const r=a.getBoundingClientRect(),row=a.closest('nav').querySelector('[data-guide-side]').getBoundingClientRect();return {width:Math.round(r.width),row:Math.round(row.width)};});
 assert.equal(top.width,top.row,'맨 위로 spans the row');
 await p.locator('.guide-side-top a').click({position:{x:top.width-12,y:10}});
 assert.ok(Math.abs(await p.evaluate(()=>document.getElementById('guide-overview').getBoundingClientRect().top))<40,'clicking beside the words still goes to the top');
 assert.deepEqual(await p.locator('.guide-top a').first().evaluate(a=>[a.textContent,getComputedStyle(a).textDecorationLine,getComputedStyle(a).fontWeight]),['↑ 목차로','underline','800']);
 assert.equal(await p.locator('.guide-toc li').evaluateAll(l=>l.every(li=>li.children.length===1&&li.firstElementChild.matches('a')&&li.firstElementChild.getBoundingClientRect().height===li.getBoundingClientRect().height)),true,'each whole box is the link');
 await p.locator('#guide-ai a[href="#guide-final"]').waitFor({state:'attached'});
 const figures=await p.evaluate(async()=>{const list=[...document.querySelectorAll('.guide-figure img')];list.forEach(i=>i.loading='eager');await Promise.all(list.map(i=>i.decode().catch(()=>{})));return {count:list.length,broken:list.filter(i=>!i.naturalWidth).length};});
 assert.deepEqual(figures,{count:16,broken:0});
 assert.deepEqual(await p.locator('#guide-refs .guide-links a').allInnerTexts(),['국가법령정보센터 · 개인정보 보호법 ↗','개인정보 처리 통합 안내서 ↗','의료기관 개인정보보호 가이드라인 ↗']);
 // A figure opens in the viewer on this page (no new tab); clicking off the picture returns to the guide.
 const pages=p.context().pages().length;
 await p.locator('[data-guide-zoom="3"]').click();await p.locator('.guide-viewer[open]').waitFor();
 assert.match(await p.locator('.guide-viewer img').getAttribute('src'),/figure-03\.webp$/);assert.match(await p.locator('.guide-viewer figcaption').innerText(),/그림 3/);
 assert.equal(p.context().pages().length,pages,'no new tab');
 await p.locator('.guide-viewer img').click();assert.equal(await p.locator('.guide-viewer[open]').count(),1,'clicking the picture keeps it open');
 await p.mouse.click(20,450);await p.locator('.guide-viewer[open]').waitFor({state:'detached'});
 await p.locator('[data-guide-zoom="5"]').click();await p.keyboard.press('Escape');await p.locator('.guide-viewer[open]').waitFor({state:'detached'});
 // Text size: three settings, the choice is kept after a reload.
 const size=()=>p.locator('.guide-page p').first().evaluate(n=>getComputedStyle(n).fontSize);
 assert.equal(await size(),'16px');
 await p.locator('[data-guide-font="xlarge"]').click();assert.equal(await size(),'20px');assert.equal(await p.locator('[data-guide-font="xlarge"]').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('.guide-title').evaluate(n=>getComputedStyle(n).borderBottomStyle),'solid','a rule separates the title from the overview');
 await p.reload();await p.locator('.guide-page').waitFor();assert.equal(await size(),'20px','text size kept');
 await p.locator('[data-guide-font="normal"]').click();
 await p.locator('footer [data-guide]').click();await p.locator('.guide-page').waitFor();
 await p.locator('#homeNav').click();await p.locator('.guide-page').waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>location.hash),'','leaving the guide drops #guide');
 const deep=await browser.newPage({viewport:{width:390,height:844}});await deep.goto(base+'/#guide-quick');await deep.locator('.guide-page').waitFor();
 assert.ok(Math.abs(await deep.evaluate(()=>document.getElementById('guide-quick').getBoundingClientRect().top))<40,'deep link opens the section');
 assert.equal(await deep.locator('.guide-side').isVisible(),false,'no side navigation on a phone');
 assert.deepEqual(errors,[]);console.log('guide page ok');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
