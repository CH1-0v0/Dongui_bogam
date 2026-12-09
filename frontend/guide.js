// 이용 안내: one page taken almost verbatim from the user manual (2. 사용설명서.hwpx).
// The table of contents links to each section; the reference links from the old dialog sit at the bottom.
const guideSizes=[[1348,926],[1348,926],[1269,847],[1236,454],[1270,284],[1273,853],[1348,926],[1271,807],[1256,629],[1258,791],[1236,775],[1246,815],[1241,624],[1255,178],[1250,841],[1253,819]];
function guideFigure(numbers,caption){
 const images=numbers.map(n=>{const file=`guide/figure-${String(n).padStart(2,'0')}.webp`,[w,h]=guideSizes[n-1];return `<a href="${file}" data-guide-zoom="${n}" aria-label="그림 ${n} 크게 보기"><img src="${file}" width="${w}" height="${h}" loading="lazy" decoding="async" alt=""></a>`;}).join('');
 return `<figure class="guide-figure">${images}<figcaption>${caption}</figcaption></figure>`;
}
const guideTop='<p class="guide-top"><a href="#guide-toc">↑ 목차로</a></p>';
function guidePage(){
 return `<div class="trail"><button data-go="0">홈</button> / 이용 안내</div><div class="title guide-title"><h1>이용 안내</h1><div class="guide-font" role="group" aria-label="글자 크기"><span aria-hidden="true">글자 크기</span>${guideFonts.map(([key,label])=>`<button type="button" data-guide-font="${key}" aria-pressed="${guideFont()===key}">${label}</button>`).join('')}</div></div>
<div class="guide-layout"><article class="guide-page" data-font="${guideFont()}">
<section id="guide-overview" class="guide-section" aria-labelledby="guide-overview-title">
 <h2 id="guide-overview-title" class="guide-heading">사이트 개요</h2>
 <p>업무를 설명해 AI로 개인정보 동의서 초안을 만들 수 있습니다. 자주 사용하는 준비된 양식을 불러오거나, 빈 양식에 직접 작성할 수도 있습니다.</p>
 ${guideFigure([1],'▲ 그림 1. 홈 화면')}
</section>
<nav id="guide-toc" class="guide-section guide-toc" aria-labelledby="guide-toc-title">
 <h2 id="guide-toc-title" class="guide-heading">목차</h2>
 <ol>
  <li><a href="#guide-ai"><span class="guide-toc-head"><span class="guide-no">01</span>AI로 동의서 작성</span><span class="guide-toc-desc">AI에게 업무를 설명하면 AI가 항목과 보유 및 이용기간, 법적 근거 등을 추천해줍니다.</span></a></li>
  <li><a href="#guide-quick"><span class="guide-toc-head"><span class="guide-no">02</span>빠른 생성</span><span class="guide-toc-desc">교육·행사, 강사료·자문료, 진료 상담 등 자주 쓰는 양식에서 시작합니다.</span></a></li>
  <li><a href="#guide-write"><span class="guide-toc-head"><span class="guide-no">03</span>동의서 작성</span><span class="guide-toc-desc">처리 목적과 항목을 입력한 뒤, 항목 분류와 법적 근거를 단계별로 입력하면 동의서를 양식에 맞게 생성해 줍니다.</span></a></li>
  <li><a href="#guide-final"><span class="guide-toc-head"><span class="guide-no">04</span>문서 편집·최종 저장</span><span class="guide-toc-desc">01~03 과정으로 만든 동의서를 최종 수정하고, 저장하거나 인쇄합니다.</span></a></li>
  <li><a href="#guide-refs"><span class="guide-toc-head"><span class="guide-no">–</span>참고 자료</span></a></li>
 </ol>
</nav>
<section id="guide-ai" class="guide-section" aria-labelledby="guide-ai-title">
 <h2 id="guide-ai-title" class="guide-chapter"><span class="guide-no">01</span>AI로 동의서 작성</h2>
 <ol class="guide-steps">
  <li>홈에서 ‘AI와 대화하며 작성하기’를 누르고, 처리하려는 개인정보 업무를 작성합니다.${guideFigure([2],'▲ 그림 2. 홈 화면 일부')}</li>
  <li>AI가 관련 법령 등을 확인하여 초안을 제시하여 줍니다.
   <ol class="guide-sub"><li>문서에 담길 내용은 오른쪽에서 확인할 수 있습니다.</li><li>추가 확인이 필요한 내용이 있는 경우 AI가 질문합니다.</li></ol>
   ${guideFigure([3],'▲ 그림 3. AI 대화와 문서 요약 화면')}${guideFigure([4],'▲ 그림 4. 그림 3의 하단 이미지')}</li>
  <li>추가할 내용이 없다면, ‘이 내용으로 동의서 만들기’를 눌러 동의서를 만들 수 있습니다.</li>
  <li>목적 외 이용이나 제3자 제공이 있으면 추가합니다. 없는 경우 ‘이 내용으로 동의서 만들기’를 누르면 4단계 문서 작성 화면으로 이동합니다. (<a href="#guide-final">04로 이동</a>)${guideFigure([5],'▲ 그림 5. 목적 외 이용 등을 추가하거나 문서 작성으로 넘어가는 화면')}</li>
 </ol>
 ${guideTop}
</section>
<section id="guide-quick" class="guide-section" aria-labelledby="guide-quick-title">
 <h2 id="guide-quick-title" class="guide-chapter"><span class="guide-no">02</span>빠른 생성(자주 쓰는 양식)</h2>
 <ol class="guide-steps">
  <li>홈에서 ‘빠른 생성’을 누르고 양식을 고릅니다.${guideFigure([6],'▲ 그림 6. 동의서 양식 목록')}</li>
  <li>제목, 목적, 항목, 기간을 업무에 맞게 수정한 후 ‘이 양식으로 시작’을 누릅니다. 여러 항목은 쉼표 또는 줄바꿈으로 구분합니다.${guideFigure([7],'▲ 그림 7. 양식 선택 후 내용 수정 가능 화면')}</li>
  <li>빠른 시작의 내용을 AI가 법률까지 검토하여 04단계(동의서 검토 단계) 화면으로 바로 이동합니다.
   <ul class="guide-sub"><li>단, 주민등록번호의 경우 법령에 근거가 있어야 처리가 가능하기 때문에 근거가 확인되지 않으면 3단계(법령 검토)로 넘어가 필요한 근거를 추가해야 합니다.</li></ul></li>
 </ol>
 ${guideTop}
</section>
<section id="guide-write" class="guide-section" aria-labelledby="guide-write-title">
 <h2 id="guide-write-title" class="guide-chapter"><span class="guide-no">03</span>동의서 작성</h2>
 <ol class="guide-steps">
  <li>홈에서 ‘동의서 생성’을 누릅니다.</li>
  <li>(1단계) 수집·이용, 목적 외 이용, 제3자 제공, 마케팅 중 해당하는 유형에 목적과 보유기간, 항목 등 값을 입력합니다.${guideFigure([8],'▲ 그림 8. 성명과 휴대전화번호를 입력한 기본 내용 작성 화면')}</li>
  <li>(2단계) 1단계에서 입력한 개인정보의 분류를 AI가 진행하기 때문에 담당자가 확인하여 필요시 수정합니다.${guideFigure([9],'▲ 그림 9. 개인정보 분류 수정 화면. 위 화면에서는 필수 항목 중 1개를 선택 항목으로 수정하였음')}</li>
  <li>(3단계) 법적 근거 찾기
   <ul class="guide-sub"><li>AI로 적용 근거를 찾거나, 알고 있는 근거가 있는 경우 직접 입력할 수 있습니다.<p class="guide-note">※ 직접 근거를 입력하는 경우에도 원하는 경우 AI 검토를 진행할 수 있습니다.</p></li></ul>
   ${guideFigure([10],'▲ 그림 10. 법적 근거 탐색 화면. 일반적으로 교육은 법적 근거가 없어 근거가 나오지 않았다.')}
   <ul class="guide-sub"><li>별도 근거를 적용하지 않은 항목은 동의항목으로 기재되고, 법적 근거를 기재한 경우 고지사항으로 기재됩니다.<p class="guide-note">※ 주민등록번호는 구체적인 허용 근거를 확인하지 않으면 다음 단계로 넘어가지 않습니다.</p></li></ul>
   ${guideFigure([11,12,13],'▲ 그림 11-13. 3단계에서 처리 근거를 직접 선택하고 있는 화면')}</li>
 </ol>
 <div class="guide-aside"><p><strong>※ 기타 안내사항</strong></p><ul class="guide-sub"><li>1~4단계에서 언제든지 상단의 메뉴를 눌러 이전 단계로 이동할 수 있습니다.</li></ul>${guideFigure([14],'▲ 그림 14. 상단의 메뉴')}</div>
 ${guideTop}
</section>
<section id="guide-final" class="guide-section" aria-labelledby="guide-final-title">
 <h2 id="guide-final-title" class="guide-chapter"><span class="guide-no">04</span>공통(4단계-문서 미리보기 및 마지막 편집)</h2>
 <ol class="guide-steps">
  <li>동의서 또는 고지서에 필요한 최소한의 기본 정보들을 입력해야 합니다.
   <ul class="guide-sub"><li>기관명</li><li>(동의를 받는 경우)<ul><li>대상에 만 14세 미만 아동이 포함되는지 여부</li><li>동의를 거부할 경우 받는 불이익</li></ul></li></ul></li>
  <li>‘내용 직접 수정하기’로 직접 내용을 수정할 수도 있습니다.</li>
  <li>‘문서 미리보기’에서 동의란, 고지사항, 쪽 나눔을 확인할 수 있습니다.</li>
  <li>‘완성하기’를 누릅니다.${guideFigure([15],'▲ 그림 15. 기본 내용 작성과 내용 직접 수정하기')}</li>
  <li>왼쪽에 동의서에 대한 최종 점검을 할 수 있는 체크리스트를 제공합니다.
   <ul class="guide-sub"><li>필요시 ‘문서 수정’을 눌러 4단계로 돌아갈 수 있습니다.</li></ul>
   ${guideFigure([16],'▲ 그림 16. 최종 점검 결과와 저장·인쇄 화면')}</li>
  <li>PDF 저장, 한글 저장, 즉시 인쇄할 수 있습니다.</li>
 </ol>
 ${guideTop}
</section>
<section id="guide-refs" class="guide-section" aria-labelledby="guide-refs-title">
 <h2 id="guide-refs-title" class="guide-heading">참고 자료</h2>
 <ul class="guide-links">
  <li><a href="https://www.law.go.kr/법령/개인정보보호법" target="_blank" rel="noopener">국가법령정보센터 · 개인정보 보호법 <span aria-hidden="true">↗</span></a></li>
  <li><a href="https://pipc.go.kr/np/cop/bbs/selectBoardArticle.do?bbsId=BS217&amp;mCode=G010030040&amp;nttId=11352" target="_blank" rel="noopener">개인정보 처리 통합 안내서 <span aria-hidden="true">↗</span></a></li>
  <li><a href="https://www.privacy.go.kr/front/bbs/bbsView.do?bbsNo=BBSMSTR_000000000049&amp;bbscttNo=11740" target="_blank" rel="noopener">의료기관 개인정보보호 가이드라인 <span aria-hidden="true">↗</span></a></li>
 </ul>
 ${guideTop}
</section>
</article><aside class="guide-side"><nav aria-labelledby="guide-side-title"><p id="guide-side-title" class="guide-side-title">바로가기</p><ol>${guideSections.map(([id,no,label])=>`<li><a href="#${id}" data-guide-side="${id}"><span class="guide-no">${no}</span>${label}</a></li>`).join('')}</ol><p class="guide-side-top"><a href="#guide-overview">↑ 맨 위로</a></p></nav></aside></div><dialog class="guide-viewer" aria-label="그림 크게 보기"><figure><img alt=""><figcaption></figcaption></figure><button type="button" class="guide-viewer-close" aria-label="닫기">×</button></dialog>`;
}

// Text size for the guide, kept in this browser.
const guideFonts=[['normal','기본'],['large','크게'],['xlarge','아주 크게']];
function guideFont(){try{const v=localStorage.getItem('dongui-guide-font');return guideFonts.some(([k])=>k===v)?v:'normal';}catch{return 'normal';}}
// Figures open in a viewer on the page; a click anywhere but the picture (or Esc, or ×) returns to the guide.
document.addEventListener('click',e=>{
 const font=e.target.closest('[data-guide-font]');
 if(font){const key=font.dataset.guideFont;try{localStorage.setItem('dongui-guide-font',key);}catch{}document.querySelector('.guide-page')?.setAttribute('data-font',key);document.querySelectorAll('[data-guide-font]').forEach(b=>b.setAttribute('aria-pressed',String(b===font)));return;}
 const zoom=e.target.closest('[data-guide-zoom]');
 if(zoom){
  e.preventDefault();const viewer=document.querySelector('.guide-viewer');if(!viewer)return;
  const img=viewer.querySelector('img');img.src=zoom.getAttribute('href');img.alt='그림 '+zoom.dataset.guideZoom;
  viewer.querySelector('figcaption').textContent=zoom.closest('figure')?.querySelector('figcaption')?.textContent||'';
  viewer.showModal();viewer.querySelector('.guide-viewer-close').focus();return;
 }
 const viewer=e.target.closest('.guide-viewer');
 if(viewer&&e.target.tagName!=='IMG')viewer.close();
});

// Side navigation: shows where the reader is and jumps to any section.
const guideSections=[['guide-overview','·','사이트 개요'],['guide-toc','·','목차'],['guide-ai','01','AI로 동의서 작성'],['guide-quick','02','빠른 생성'],['guide-write','03','동의서 작성'],['guide-final','04','문서 편집·최종 저장'],['guide-refs','·','참고 자료']];
let guideObserver=null;
function observeGuide(){
 guideObserver?.disconnect();
 const links=new Map([...document.querySelectorAll('[data-guide-side]')].map(a=>[a.dataset.guideSide,a]));if(!links.size||!('IntersectionObserver' in window))return;
 const visible=new Set();
 const mark=()=>{const current=guideSections.map(([id])=>id).find(id=>visible.has(id));if(!current)return;for(const [id,a] of links)a.toggleAttribute('aria-current',id===current);if(current)links.get(current).setAttribute('aria-current','location');};
 guideObserver=new IntersectionObserver(entries=>{for(const e of entries)e.isIntersecting?visible.add(e.target.id):visible.delete(e.target.id);mark();},{rootMargin:'-20% 0px -60% 0px'});
 for(const id of links.keys()){const section=document.getElementById(id);if(section)guideObserver.observe(section);}
}
