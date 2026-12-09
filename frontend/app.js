const app = document.querySelector('#app');
const labels = ['기본 내용 작성','항목 분류 검토','법적 근거 탐색','문서 작성 및 미리보기'];
const descriptions = ['이용 목적, 보유기간과 개인정보 항목을 입력합니다.','개인정보 항목의 분류와 필수 여부를 확인합니다.','업무에 적용할 처리 근거를 찾아 확인합니다.','기관명을 입력하고 동의서 초안을 검토해 A4 문서로 출력합니다.'];
const groupNames = { collect:'개인정보 수집·이용', extra:'목적 외 이용', provide:'제3자 제공', marketing:'홍보 또는 마케팅 관련 개인정보' };
const categoryNames = { required:'일반 개인정보 (필수)', optional:'일반 개인정보 (선택)', general:'일반 개인정보', sensitive:'민감정보', sensitiveRequired:'민감정보 (필수)', sensitiveOptional:'민감정보 (선택)', unique:'고유식별정보' };
const group = enabled => ({enabled,purpose:'',period:'',optionalPurpose:'',optionalPeriod:'',recipient:'',outside:false,items:[]});
const newDraft = () => ({agency:'',groups:{collect:group(true),extra:group(false),provide:group(false),marketing:group(false)},refusals:{},title:'',child:null,edits:{},search:false,groundDraft:null,grounds:[],intro:''});
let state = newDraft();
function hasDraftChanges(){
 const ignoreEmptyRows=(key,value)=>key==='items'?value.filter(item=>item.name.trim()||item.required||item.manualName):value;
 return JSON.stringify(state,ignoreEmptyRows)!==JSON.stringify(newDraft());
}
let step=0, reached=0, tab='collect', message='';
let basicsChecked=false;
let finalDocument=null;
let documentEditing=false;
const safe = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const id = () => crypto.randomUUID();
const itemGroup = (key,g,i) => key==='collect'&&!i.required?{...g,purpose:g.optionalPurpose?.trim()||g.purpose,period:g.optionalPeriod?.trim()||g.period}:g;
const entries = () => Object.entries(state.groups).flatMap(([key,g])=>g.enabled?g.items.filter(i=>i.name.trim()).map(i=>({key,g:itemGroup(key,g,i),i})):[]);
const getItem = key => Object.values(state.groups).flatMap(g=>g.items).find(i=>i.id===key);
const itemNameKey = name => name.normalize('NFKC').toLowerCase().replace(/[\s·._-]+/g,'');
const itemNames = new Map(
 [
  ['성명','이름','성함'],
  ['휴대전화번호','휴대폰번호','핸드폰번호','휴대전화 연락처','휴대폰 연락처','모바일 전화번호','셀폰 번호'],
  ['전화번호','전화 연락처'],
  ['연락처','연락 가능한 번호'],
  ['유선전화번호','유선번호','일반전화번호','고정전화번호'],
  ['자택 전화번호','집 전화번호'],
  ['직장 전화번호','회사 전화번호','직장 유선전화'],
  ['업무용 연락처','업무 연락처'],
  ['팩스번호','FAX 번호'],
  ['이메일 주소','이메일','메일주소','전자우편주소','e-mail 주소'],
  ['주소','우편 주소'],
  ['상세주소','주소 상세'],
  ['우편번호','우편 코드','ZIP 코드'],
  ['자택 주소','집 주소'],
  ['배송지 주소','배송 주소','배송지'],
  ['직장 주소','회사 주소'],
  ['생년월일','출생일'],
  ['성별'],
  ['연령','나이'],
  ['국적'],
  ['소속','소속명'],
  ['소속 기관명','소속 업체명','소속 회사명','소속 기업명'],
  ['부서명','소속 부서','부서 이름'],
  ['직위'],
  ['직급'],
  ['사번','사원번호','직원번호','임직원 번호'],
  ['학번','학생번호'],
  ['학교명','학교 이름'],
  ['학년'],
  ['반 번호','학급 번호'],
  ['회원번호','회원 식별번호','회원 고유번호'],
  ['계정 아이디','로그인 아이디','로그인 ID','계정 ID'],
  ['닉네임','별명'],
  ['IP 주소','IP','아이피 주소'],
  ['접속 시간','접속 시각'],
  ['기기 식별자','단말기 식별자','기기 ID','단말기 ID'],
  ['설문 응답 내용','설문 응답','설문 답변','설문 답변 내용'],
  ['개인을 식별할 수 있는 사진·영상'],
  ['출입 기록','출입 이력','출입 내역'],
  ['출입증 번호','출입증 식별번호'],
  ['차량번호','차량 등록번호','자동차 등록번호','자동차 번호'],
  ['은행명','은행 이름'],
  ['계좌번호','은행 계좌번호'],
  ['예금주명','예금주 이름','예금주 성명'],
  ['주민등록번호','주민번호'],
  ['외국인등록번호','외국인 등록 번호'],
  ['여권번호','여권 번호','여권 식별번호'],
  ['운전면허번호','운전면허증 번호'],
  ['건강정보']
 ].flatMap(([canonical,...aliases])=>[canonical,...aliases].map(name=>[itemNameKey(name),canonical]))
);
const standardItemName = name => itemNames.get(itemNameKey(name)) || name.trim();
const knownItemName = name => itemNames.has(itemNameKey(name));
function itemNameDistance(left,right){
 let row=Array.from({length:right.length+1},(_,index)=>index);
 for(let i=1;i<=left.length;i++){
  const next=[i];
  for(let j=1;j<=right.length;j++){
   next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(left[i-1]!==right[j-1]));
  }
  row=next;
 }
 return row[right.length];
}
function similarItemNames(name){
 const key=itemNameKey(name);
 if(key.length<2||key.length>40||itemNames.has(key))return [];
 const scores=new Map();
 for(const [alias,standard] of itemNames){
  const short=key.length<=3;
  const limit=key.length>=8?2:1;
  if(short?alias.length!==key.length:Math.abs(alias.length-key.length)>limit)continue;
  const left=short?key.normalize('NFD'):key;
  const right=short?alias.normalize('NFD'):alias;
  const distance=itemNameDistance(left,right);
  if(distance<=limit&&distance<(scores.get(standard)??Infinity))scores.set(standard,distance);
 }
 return [...scores].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0],'ko')).slice(0,3).map(([standard])=>standard);
}
const rnn = name => /주민\s*등록\s*번호|주민번호/.test(standardItemName(name));
const statutorySensitiveNames=new Set(['종교','사상','신념','사상·신념','성생활','정치적 견해','노동조합 가입','노동조합 가입·탈퇴','정당 가입','정당 가입·탈퇴','건강정보','건강 정보','진단명','병력','복약정보','유전정보','유전자검사 결과','범죄경력','범죄경력자료','생체인식정보','인종','민족','정당 가입 여부','노동조합 가입 여부','건강 상태','정치적 성향','인종 정보','민족 정보','범죄경력 여부','지문 인증정보','안면 인식정보'].map(itemNameKey));
function signal(name){
 name=standardItemName(name);
 if(rnn(name)||/여권\s*번호|운전면허\s*번호|외국인등록\s*번호/.test(name))return 'unique';
 if(statutorySensitiveNames.has(itemNameKey(name)))return 'sensitive';
 if(/종교|사상|신념|성생활|정치|노동조합|정당|건강|유전|범죄|병력|진단|질병|장애|상담|생체|인종|민족|복약|심리/.test(name))return 'possible';
 return 'general';
}
const sensitivityFingerprint=i=>JSON.stringify([i.name.trim(),entries().find(e=>e.i===i)?.g.purpose||'']);
const currentSensitivity=i=>i.sensitivity?.fingerprint===sensitivityFingerprint(i)?i.sensitivity:null;
function suggested(i){
 const value=signal(i.name);if(value==='sensitive'||value==='unique')return value;
 const result=currentSensitivity(i);
 if(result?.verdict==='high')return 'sensitive';
 if(result?.verdict==='general')return 'general';
 return value==='possible'?'sensitive':'general';
}
const kind=i=>rnn(i.name)?'unique':presetKind(i)||i.kind||suggested(i);
function hint(i){
 const standard=standardItemName(i.name);
 if(standard!==i.name.trim())return '권장 표기 · '+standard;
 const type=signal(i.name),result=currentSensitivity(i);
 if(type==='sensitive')return '민감정보';
 if(type==='unique')return rnn(standard)?'주민등록번호 · 별도 처리 근거 확인':'고유식별정보';
 if(result?.status==='loading')return '민감정보 가능성 확인 중…';
 if(result?.verdict==='high')return '민감정보 가능성 높음'+(result.included?.length?'('+result.included.join('·')+' 사항 포함)':'');
 if(result?.verdict==='general')return '민감정보 가능성 낮음';
 if(result?.verdict==='uncertain')return '민감정보 가능성 확인 필요';
 if(result?.status==='error')return '민감정보 가능성 미확인';
 return type==='possible'?'민감정보 가능성 미확인':knownItemName(i.name)?'일반 개인정보':'민감정보 가능성 확인 필요';
}
let sensitivityTimer,sensitivityFlight=null;
function scheduleSensitivity(){
 clearTimeout(sensitivityTimer);sensitivityTimer=setTimeout(()=>{if(step===1)checkSensitivity();},1200);
}
function refreshSensitivityHints(){
 if(step===1){for(const {i} of entries()){const node=document.getElementById('hint-'+i.id);if(node){node.innerHTML=itemNameHelp(i);node.closest('.item-row').dataset.personalKind=kind(i);}}refreshItemRiskBadges();}
 if(step===2)render();
 const status=document.querySelector('#sensitivity-status');if(status){const failed=entries().filter(({i})=>currentSensitivity(i)?.status==='error').length;status.innerHTML=sensitivityFlight?'민감정보 여부를 확인하고 있습니다…':failed?`민감정보 가능성 미확인 ${failed}개 <button data-retry-classification>다시 확인</button>`:'';}
}
async function checkSensitivity(force=false){
 clearTimeout(sensitivityTimer);
 if(sensitivityFlight){await sensitivityFlight;return checkSensitivity(force);}
 const pending=entries().filter(({i})=>i.manualName&&!['sensitive','unique'].includes(signal(i.name))&&!knownItemName(i.name)&&i.name.trim().length>=2&&(!currentSensitivity(i)||force&&currentSensitivity(i).status==='error')).slice(0,20);
 if(!pending.length)return;
 const draftState=state;
 const batch=pending.map(({i,g})=>({i,fingerprint:sensitivityFingerprint(i),id:i.id,name:i.name,purpose:g.purpose}));
 for(const item of batch)item.i.sensitivity={fingerprint:item.fingerprint,status:'loading'};
 sensitivityFlight=(async()=>{
  try{
   const result=await lawRequest('/api/privacy/classify',{items:batch.map(({id,name,purpose})=>({id,name,purpose}))});
   for(const item of batch){
    if(state!==draftState||getItem(item.id)!==item.i||sensitivityFingerprint(item.i)!==item.fingerprint)continue;
    const row=result.items.find(row=>row.id===item.id);
    item.i.sensitivity={fingerprint:item.fingerprint,status:'done',verdict:row?.verdict||'uncertain',included:(row?.included||[]).filter(value=>['건강','사상·신념','정치적 견해','가입·탈퇴','성생활','유전','범죄경력','생체인식','인종·민족','사생활'].includes(value)).slice(0,2)};
   }
  }catch{for(const item of batch)if(state===draftState&&getItem(item.id)===item.i&&sensitivityFingerprint(item.i)===item.fingerprint)item.i.sensitivity={fingerprint:item.fingerprint,status:'error'};}
 })();
 refreshSensitivityHints();await sensitivityFlight;sensitivityFlight=null;refreshSensitivityHints();
 if(state===draftState&&(step===1||step===2))await checkSensitivity();
}
function itemNameHelp(item){
 if(!item.name.trim())return '';
 const standard=standardItemName(item.name);
 const exact=standard!==item.name.trim();
 const suggestions=exact?[standard]:similarItemNames(item.name);
 const classification=`<span class="item-classification">${safe(hint(item))}</span><span class="item-risk" data-item-risk="${item.id}" ${itemCollectionRisk(item)?'':'hidden'}>과다수집 가능성 있음</span>`;
 if(!suggestions.length)return classification;
 const label=exact?'권장 표기':'비슷한 항목명 · 적용할 이름을 선택하세요';
 return `${classification}<span>${label}</span>${suggestions.map(name=>`<button type="button" data-item-suggestion="${safe(name)}" aria-label="${safe(name)} 적용">${safe(name)}</button>`).join('')}`;
}
const requiredMark = '<span class="required-mark" aria-hidden="true">*</span>';
const field = (label,path,value,placeholder='',area=false,required=false) => {
 const attrs=`data-path="${path}" placeholder="${safe(placeholder)}" ${required?'required':''}`;
 const control=area?`<textarea ${attrs}>${safe(value)}</textarea>`:`<input ${attrs} value="${safe(value)}">`;
 return `<label class="field"><span>${safe(label)}${required?requiredMark:''}</span>${control}</label>`;
};
const checkbox = (label,attrs,checked,required=false) => `<label class="check"><input type="checkbox" ${attrs} ${checked?'checked':''} ${required?'required':''}>${label}${required?requiredMark:''}</label>`;
function home(){
 return `
  <div class="home-entry">
   <section class="home-hero" aria-labelledby="home-title">
    <div class="home-intro">
     <p class="home-kicker">개인정보 동의서 작성 도구</p>
     <h1 id="home-title">개인정보 동의서,<br>업무에 맞게.</h1>
     <p class="home-description">초안 작성부터 출력까지 AI로 쉽고 빠르게 동의서를 만드세요.</p>
     <div class="actions home-actions">
      <button class="primary" data-quick-create>빠른 생성 <span aria-hidden="true">↗</span></button>
      <button data-start>동의서 생성 <span aria-hidden="true">→</span></button>
     </div>
     ${hasDraftChanges()&&!workSession?`<div class="info home-resume"><p>${finalDocument?'완성한 최종본':'작성 중인 문서'}이 이 탭에 24시간 동안 보관되어 있습니다.</p><button data-resume-draft>${finalDocument?'최종본 이어서 보기':'이어서 작성하기'}</button></div>`:''}
    </div>
   </section>
  </div>
  <section class="home-process" aria-labelledby="process-title">
   <h2 id="process-title">동의서 작성 절차</h2>
   <ol>${labels.map((label,n)=>`<li><h3>${label}</h3><p>${descriptions[n]}</p></li>`).join('')}</ol>
  </section>
 `;
}
// Third-party provision and marketing have no required/optional choice.
const canSetRequired = key => Object.hasOwn(groupNames,key)&&hasRequiredChoice(key);
const itemPresetGroups = [
 ['일반 개인정보', ['성명','휴대전화번호','전화번호','생년월일','이메일 주소','성별','주소','부서명','소속 기관명','업무용 연락처','은행명','계좌번호','예금주명']],
 ['민감정보', ['건강정보','범죄경력']],
 ['고유식별정보', ['주민등록번호','외국인등록번호','운전면허번호','여권번호']]
];
const itemPresetNames = new Set(itemPresetGroups.flatMap(([,names])=>names));
function presetKind(item){const name=standardItemName(item.name);const index=itemPresetGroups.findIndex(([,names])=>names.includes(name));return ['general','sensitive','unique'][index]||'';}
// Unique identifiers (resident numbers included) are always required.
function enforceRequired(item){if(rnn(item.name)||kind(item)==='unique')item.required=true;else if(state.groups.marketing.items.includes(item))item.required=false;return item;}
function syncRequiredControl(item){
 enforceRequired(item);const control=document.querySelector(`[data-required="${item.id}"]`),holder=document.querySelector(`[data-item-row="${item.id}"] .item-controls`);
 // Unique identifiers are always required and show no switch.
 if(kind(item)==='unique'){if(control)control.closest('.required-switch').outerHTML=canSetRequired(groupKeyOf(item))?requiredSlot:'';return;}
 if(state.groups.marketing.items.includes(item)){if(control)control.closest('.required-switch').outerHTML='<span class="pill">선택</span>';return;}
 if(control)control.closest('.required-switch').outerHTML=requiredSwitch(item,'항목');
 else if(holder&&canSetRequired(groupKeyOf(item))){holder.querySelector('.pill,.required-slot')?.remove();holder.insertAdjacentHTML('afterbegin',requiredSwitch(item,'항목'));}
}

const isManualItemName = item => item.manualName || Boolean(item.name && !itemPresetNames.has(item.name));
const dragHandle=(item,key)=>`<span class="drag-handle" role="button" tabindex="0" draggable="true" data-drag-item="${item.id}" data-drag-group="${key}" aria-label="${safe(item.name||'빈 항목')} 이동" aria-description="위아래 화살표로 순서 변경, 분류 화면에서는 좌우 화살표로 분류 변경">⠿</span>`;
function itemNameControl(item,index){
 const manual=isManualItemName(item),selected=manual?'custom':item.name;
 const options=itemPresetGroups.flatMap(([label,names])=>[{label},...names.map(name=>({name,value:name}))]).concat({label:'직접 입력'},{name:'직접 입력',value:'custom'});
 return `<div class="field item-name"><div class="item-input-line ${manual?'manual-input-line':''}"><div class="item-picker"><select class="native-item-choice" id="item-choice-${item.id}" data-item-preset="${item.id}" tabindex="-1" aria-hidden="true" required><option value="" ${selected?'':'selected'}>항목을 선택하세요</option>${options.filter(o=>o.value).map(o=>`<option value="${safe(o.value)}" ${selected===o.value?'selected':''}>${safe(o.name)}</option>`).join('')}</select><button id="item-trigger-${item.id}" type="button" data-item-menu="${item.id}" role="combobox" aria-label="${index+1} 개인정보 항목명" aria-expanded="false" aria-controls="item-options-${item.id}" aria-haspopup="listbox">${safe(manual?'직접 입력':item.name||'항목을 선택하세요')} <span aria-hidden="true">⌄</span></button><div id="item-options-${item.id}" class="item-options" role="listbox" aria-label="개인정보 항목" hidden>${options.map(o=>o.label?`<div class="item-option-group" data-group-name="${safe(o.label)}" role="presentation">${safe(o.label)}</div>`:`<button type="button" role="option" data-select-item="${item.id}" data-value="${safe(o.value)}" aria-selected="${selected===o.value}">${safe(o.name)}</button>`).join('')}</div></div>${manual?`<input type="text" aria-label="${index+1} 개인정보 항목명 직접 입력" autocomplete="off" data-name="${item.id}" value="${safe(item.name)}" required>`:''}</div></div>`;
}
function basics(){
 return Object.entries(state.groups).map(([key,g])=>{
  const title=key==='provide'?'제공받는 자의 ':'';
  const hasRequiredControls=canSetRequired(key);
  return `<section class="panel"><div class="panelhead"><h2>${groupNames[key]}</h2>${checkbox(groupNames[key]+' 사용',`data-enable="${key}"`,g.enabled)}</div>${g.enabled?`<div class="pair">${key==='provide'?field('제공받는 자','groups.provide.recipient',g.recipient,'기관 또는 법인명',false,true)+checkbox('수집 목적 외 제3자 제공','data-outside',g.outside):''}${field(title+'이용 목적',`groups.${key}.purpose`,g.purpose,'예: 프로그램 신청 관리',false,true)}${field(title+'보유 및 이용 기간',`groups.${key}.period`,g.period,'예: 사업 종료 후 1년',false,true)}</div>${key==='collect'?`<fieldset class="optional-details"><legend>선택 항목의 이용 조건</legend><div class="pair">${field('선택 항목 이용 목적','groups.collect.optionalPurpose',g.optionalPurpose,'필수항목과 같으면 공백')}${field('선택 항목 보유 및 이용 기간','groups.collect.optionalPeriod',g.optionalPeriod,'필수항목과 같으면 공백')}</div></fieldset>`:''}<div class="actions bulk-required"><strong>항목명</strong>${hasRequiredControls?`<button data-bulk-required="${key}" value="required" ${g.items.length?'':'disabled'}>모두 필수</button><button data-bulk-required="${key}" value="optional" ${g.items.length?'':'disabled'}>모두 선택</button>`:''}</div><div class="item-list">${g.items.map((i,n)=>`<div class="item-row" data-personal-kind="${kind(i)}" data-item-row="${i.id}" data-item-group="${key}">${dragHandle(i,key)}${itemNameControl(i,n)}<div class="item-controls">${kind(i)==='unique'?(hasRequiredControls?requiredSlot:''):hasRequiredControls?requiredSwitch(i,'항목 '+(n+1)):key==='marketing'?'<span class="pill">선택</span>':''}<button class="danger" data-delete="${i.id}" aria-label="항목 ${n+1} 삭제">삭제</button></div><div class="notice item-hint" id="hint-${i.id}">${itemNameHelp(i)}</div></div>`).join('')}</div><div class="actions item-add-actions">${key==='collect'?'<p class="muted">필요한 항목명만 추가하세요. 실제 이름이나 전화번호는 입력하지 마세요.</p>':''}<button data-add="${key}">＋ 항목 추가</button></div>`:'<p class="muted">필요한 처리 유형만 선택하세요.</p>'}</section>`;
 }).join('')+`<p class="muted">민감정보일 가능성이 높은 항목은 다음 단계에서 우선 민감정보로 분류합니다.</p><p id="sensitivity-status" class="notice" role="status"></p>`;
}
// Keeps a unique identifier's row aligned with rows that have a switch.
const requiredSlot='<span class="required-switch required-slot" aria-hidden="true"><span class="required-track"></span><span>필수</span></span>';
const requiredSwitch = (item,label) => {const fixed=rnn(item.name)||kind(item)==='unique';return `<label class="required-switch"><input type="checkbox" role="switch" aria-label="${safe(label)} 필수 여부" data-required="${item.id}" ${item.required||fixed?'checked':''} ${fixed?'disabled title="고유식별정보는 필수로 고정됩니다"':''}><span class="required-track" aria-hidden="true"></span><span aria-hidden="true">${fixed?'필수 고정':item.required?'필수':'선택'}</span></label>`;};
const classificationGroups=['required','optional','sensitive','unique'];
// Only collection and use beyond the purpose ask for required/optional consent; provision and marketing do not.
const hasRequiredChoice=key=>['collect','extra'].includes(key);
const groupKeyOf=item=>Object.keys(state.groups).find(k=>state.groups[k].items.includes(item));
const stepClasses=key=>hasRequiredChoice(key)?['required','optional','sensitiveRequired','sensitiveOptional','unique']:['general','sensitive','unique'];
const classKind=category=>category.startsWith('sensitive')?'sensitive':category==='unique'?'unique':'general';
// Step 2 column of an item: kind, split by required/optional where the processing type has that choice.
const stepClass=({i,key})=>{key??=groupKeyOf(i);const k=kind(i);if(k==='unique')return 'unique';if(!hasRequiredChoice(key))return k;return k==='sensitive'?(i.required?'sensitiveRequired':'sensitiveOptional'):(i.required?'required':'optional');};
const entryClass=({i})=>kind(i)!=='general'?kind(i):i.required?'required':'optional';
function classify(){
 const card=(key,category,title)=>{
  const items=entries().filter(e=>e.key===key&&stepClass(e)===category);
  return `<section class="class-card" data-drop-group="${key}" data-drop-category="${category}"><h3>${title} <span class="pill">${items.length}</span></h3>${items.map(({i})=>`<div class="class-item" data-item-row="${i.id}" data-item-group="${key}">${dragHandle(i,key)}<b>${safe(i.name)}</b><select class="native-item-choice" tabindex="-1" aria-hidden="true" aria-label="${safe(i.name)} 분류" data-kind="${i.id}">${stepClasses(key).map(c=>`<option value="${c}" ${c===stepClass({i,key})?'selected':''} ${canChangeClassification(i,c)?'':'disabled'}>${categoryNames[c]}</option>`).join('')}</select><button class="danger" data-delete="${i.id}" aria-label="${safe(i.name)} 삭제">삭제</button></div>`).join('')}${!items.length?`<p class="empty-class">${category==='unique'?'고유식별정보는 다른 분류로 이동할 수 없습니다.':'항목을 여기로 이동'}</p>`:''}</section>`;
 };
 // Every kind has the same outer heading; unsplit kinds use a single item lane.
 const solo=(key,category)=>box(categoryNames[category],card(key,category,'항목'));
 const box=(title,body,pair=false)=>`<div class="class-box ${pair?'class-box-pair':''}"><h3 class="class-box-title">${title}</h3><div class="${pair?'class-pair':'class-single'}">${body}</div></div>`;
 return '<p class="muted">일반 개인정보와 민감정보는 각각 필수·선택 사이에서 이동할 수 있습니다. 미리 정해진 민감정보·고유식별정보는 해당 영역 안에서만 이동할 수 있으며, 직접 입력 항목은 분류를 검토해 주세요.</p>'+Object.entries(state.groups).map(([key,g])=>`<section class="panel classification-section" data-class-group="${key}"><h2>${key==='collect'?'개인정보':groupNames[key]}</h2>${g.enabled?`<div class="class-grid ${hasRequiredChoice(key)?'class-grid-choice':'class-grid-flat'}">${hasRequiredChoice(key)
  ?box('일반 개인정보',card(key,'required','필수')+card(key,'optional','선택'),true)+box('민감정보',card(key,'sensitiveRequired','필수')+card(key,'sensitiveOptional','선택'),true)+solo(key,'unique')
  :solo(key,'general')+solo(key,'sensitive')+solo(key,'unique')}</div>`:'<p class="muted">사용하지 않는 처리 유형입니다.</p>'}</section>`).join('');
}
function sortRequired(g){g.items=[...g.items.filter(i=>i.required),...g.items.filter(i=>!i.required)];}
function changeRequired(item,value){
 if(rnn(item.name)||kind(item)==='unique')value=true;
 if(!rnn(item.name)&&state.groups.marketing.items.includes(item)){item.required=false;return;}
 const g=Object.values(state.groups).find(g=>g.items.includes(item));g.items=g.items.filter(i=>i!==item);item.required=value;
 const required=g.items.filter(i=>i.required),optional=g.items.filter(i=>!i.required);
 if(value)required.push(item);else optional.unshift(item);g.items=[...required,...optional];
}
function canChangeClassification(item,category){
 const key=groupKeyOf(item);if(!stepClasses(key).includes(category))return false;
 const current=stepClass({i:item,key}),fixed=presetKind(item),target=classKind(category);
 if(fixed==='sensitive')return target==='sensitive';
 if(fixed==='general'&&target!=='general')return false;
 if(current==='unique'||category==='unique')return current===category;
 return true;
}
function changeClassification(item,category){
 if(!canChangeClassification(item,category))return false;
 item.kind=classKind(category);
 if(['required','sensitiveRequired'].includes(category))changeRequired(item,true);
 else if(['optional','sensitiveOptional'].includes(category))changeRequired(item,false);
 else if(category==='unique')changeRequired(item,true);
 invalidateItems([item]);return true;
}
const reference = 'https://www.law.go.kr/법령/개인정보보호법';
const groundTypes={collect:'일반 수집',provide:'목적 내 제공',outside:'목적 외 이용·제공'};
const groundType=entry=>entry.key==='extra'||entry.key==='provide'&&entry.g.outside?'outside':entry.key==='provide'?'provide':'collect';
const groundEntries=type=>entries().filter(entry=>groundType(entry)===type);
const groundInitial=type=>({type,basisCode:'',law:'',article:'',paragraph:'',clause:'',excerpt:'',reason:'',ids:[],specific:false,conditionsConfirmed:false,authorityConfirmed:false,verified:false,pipaVerified:false,supportVerified:false});
let lawSearch={busy:false,candidates:[],error:'',note:'',mode:'live',rejected:[],version:0,dismissed:[]};
let apiStatus=null,apiStatusExpires=0,apiStatusFlight=null,lawActionBusy=false,editorOpen=false;
/* The document draft, including the finished document, is kept in this tab for 24 hours after the last change,
   like the chat. It survives a refresh, the home screen and leaving the site in the same tab; nothing goes to a server. */
const draftStorageKey='dongui-draft-v1',draftStorageTtl=86400000;
let draftSaveTimer;
function saveDraft(){
 clearTimeout(draftSaveTimer);
 try{
  if(!hasDraftChanges()){sessionStorage.removeItem(draftStorageKey);return;}
  const editing=step>=1&&step<=5?step:lastDraftStep;
  sessionStorage.setItem(draftStorageKey,JSON.stringify({expires:Date.now()+draftStorageTtl,step:editing,reached,tab,state,finalDocument,lawSearch:{...lawSearch,busy:false}}));
 }catch{}
}
function scheduleDraftSave(){clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(saveDraft,300);}
function clearSavedDraft(){clearTimeout(draftSaveTimer);lastDraftStep=1;try{sessionStorage.removeItem(draftStorageKey);}catch{}}
let lastDraftStep=1;
// The guide is its own screen; the work in progress stays saved and the header menus return to it.
function openGuide(){closeItemMenus();step=-2;history.replaceState(null,'',location.pathname+location.search+'#guide');render();scrollTo(0,0);}
function resumeDraft(){go(finalDocument?5:hasDraftChanges()?Math.max(1,Math.min(lastDraftStep,reached||1)):1);}
function restoreDraft(){
 try{
  const saved=JSON.parse(sessionStorage.getItem(draftStorageKey)||'null');if(!saved)return false;
  if(!Number.isFinite(saved.expires)||saved.expires<=Date.now()||!saved.state?.groups){clearSavedDraft();return false;}
  state={...newDraft(),...saved.state};finalDocument=saved.finalDocument&&typeof saved.finalDocument.html==='string'?saved.finalDocument:null;
  if(saved.lawSearch&&Array.isArray(saved.lawSearch.candidates))lawSearch={...lawSearch,...saved.lawSearch,busy:false,version:lawSearch.version+1};
  reached=Math.max(0,Math.min(4,Number(saved.reached)||1));tab=state.groups[saved.tab]?saved.tab:'collect';
  lastDraftStep=saved.step===5&&finalDocument?5:Math.max(1,Math.min(reached||1,Number(saved.step)||1,4));
  return true;
 }catch{clearSavedDraft();return false;}
}
const lawContext=entry=>groundType(entry);
const lawClassification=i=>rnn(i.name)?'rnn':kind(i);
const draftOptions=draft=>{
 const rows=groundEntries(draft.type),ctx=rows[0]?lawContext(rows[0]):'collect';
 const classes=new Set(rows.map(({i})=>lawClassification(i)));
 return Object.entries(LawBasis.rules).filter(([,r])=>r.effect!=='consent'&&r.contexts.includes(ctx)&&(!r.supplement||classes.has(r.supplement)));
};
const needsResidentSupplement=draft=>{
 const rule=LawBasis.rules[draft.basisCode];
 return rule?.needsLaw&&rule.effect==='notice'&&draft.ids.some(id=>rnn(getItem(id)?.name||''));
};
const requiresResidentConfirmation=draft=>draft.basisCode==='residentLaw'?draft.ids.length>0:needsResidentSupplement(draft);
function additionalCodes(draft){
 const codes=(draft.additionalBasisCodes||[]).filter(code=>code!=='residentLaw'&&draft.ids.some(id=>LawBasis.rules[code]?.supplement===lawClassification(getItem(id))));
 return needsResidentSupplement(draft)&&draft.specific?[...codes,'residentLaw']:codes;
}
const applicableEntries=draft=>groundEntries(draft.type).filter(({i})=>!LawBasis.rules[draft.basisCode]?.supplement||LawBasis.rules[draft.basisCode].supplement===lawClassification(i));
const sourceLink=url=>{try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='www.law.go.kr'?u.href:reference;}catch{return reference;}};
const articleNumber=value=>value.trim().replace(/\s/g,'').replace(/^제/,'').replace(/^([0-9]+)조(?:의([0-9]+))?$/,(_,n,sub)=>sub?n+'의'+sub:n);
const subNumber=(value,unit)=>value.trim().replace(/\s/g,'').replace(/^제/,'').replace(new RegExp(unit+'$'),'');
const clauseLabel=value=>'제'+String(value).replace(/^(\d+)(?:의(\d+))?$/,(_,n,sub)=>n+'호'+(sub?'의'+sub:''));
const cite=draft=>[draft.law?.trim(),draft.article?'제'+draft.article.replace(/^(\d+)(?:의(\d+))?$/,(_,n,sub)=>n+'조'+(sub?'의'+sub:'')):'',draft.paragraph?'제'+draft.paragraph+'항':'',draft.clause?clauseLabel(draft.clause):''].filter(Boolean).join(' ');
const unresolvedRnn=()=>entries().filter(e=>rnn(e.i.name)&&!LawBasis.notice(e.i.bases,lawContext(e),'rnn'));
const groundDisplayKey=b=>JSON.stringify([b.basisCode,b.law?.replace(/\s/g,''),b.article,b.paragraph,b.clause,b.mst]);
function groundPurpose(list){
 const purposes=[...new Set(list.map(({g})=>g.purpose.trim()).filter(Boolean))],recipients=[...new Set(list.map(({g})=>g.recipient?.trim()).filter(Boolean))];
 return `<p class="ground-purpose muted">${purposes.map(safe).join(' / ')}${recipients.length?' · 제공받는 자: '+recipients.map(safe).join(', '):''}</p>`;
}
// Cancel only the chosen basis. Supplements of a bundle go with it only when no other general basis remains in that bundle.
function groundsAfterRemoval(grounds,id){const removed=grounds.find(b=>b.id===id);if(!removed)return grounds;let rest=grounds.filter(b=>b.id!==id);if(removed.bundleId&&!removed.bundleSupplement&&!rest.some(b=>b.bundleId===removed.bundleId&&!b.bundleSupplement))rest=rest.filter(b=>b.bundleId!==removed.bundleId);return rest;}
function apiErrorMessage(error){
 if(error.name==='TimeoutError'||error.name==='AbortError')return '응답이 늦어 요청을 중단했습니다. 항목을 줄여 다시 검색하거나 법령 검색·근거 추가를 사용하세요.';
 if(error instanceof TypeError)return '서버와 연결이 끊겼습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요. 대화와 확인한 내용은 유지됩니다.';
 return (error.message||'요청을 처리하지 못했습니다.').replaceAll('OpenRouter','AI 서비스').replaceAll('OPENROUTER_API_KEY','AI 연결 설정');
}
async function readApiStatus(force=false){
 if(!['http:','https:'].includes(location.protocol))throw new Error('python server.py 실행 후 http://127.0.0.1:3000으로 접속하세요. HTML 파일을 직접 열면 검색할 수 없습니다.');
 if(!force&&apiStatus&&Date.now()<apiStatusExpires)return apiStatus;
 if(apiStatusFlight)return apiStatusFlight;
 apiStatusFlight=(async()=>{
  let response;try{response=await fetch('/api/status',{signal:AbortSignal.timeout(10000),cache:'no-store'});}catch(error){throw new Error(apiErrorMessage(error));}
  if(!response.ok)throw new Error('server.py가 실행 중인지 확인하세요.');
  let result;try{result=await response.json();}catch{throw new Error('서버가 올바르게 응답하지 않습니다. server.py로 실행한 주소를 확인하세요.');}
  if(result.app!=='dongui'||result.apiVersion!==8)throw new Error('이전 버전 서버가 실행 중입니다. Ctrl+C로 종료하고 최신 폴더에서 python server.py를 다시 실행하세요.');
  apiStatus=result;apiStatusExpires=Date.now()+30000;return result;
 })();
 try{return await apiStatusFlight;}finally{apiStatusFlight=null;}
}
async function lawRequest(path,data){
 const body=JSON.stringify(data);
 for(let attempt=0;attempt<2;attempt++){
  const status=await readApiStatus(attempt>0);let response;
  try{response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':status.csrfToken},body,signal:AbortSignal.timeout((path.endsWith('/search')||path==='/api/work/plan')?660000:path.endsWith('/review')?120000:path.endsWith('/classify')?120000:90000)});}catch(error){throw new Error(apiErrorMessage(error));}
  let result;try{result=await response.json();}catch{throw new Error(response.status>=500||response.status===0?`서버가 처리 시간·자원 한도에 걸려 응답을 완성하지 못했습니다(HTTP ${response.status}). 대화와 확인한 내용은 유지됩니다. 잠시 후 다시 시도해 주세요.`:`응답을 읽지 못했습니다(HTTP ${response.status}). 잠시 후 다시 시도해 주세요.`);}
  // Only replay a CSRF rejection, which occurs before any API work or billing.
  if(attempt===0&&response.status===403&&String(result.error||'').includes('새로고침'))continue;
  if(!response.ok){const error=new Error(result.error||'요청에 실패했습니다.');error.status=response.status;throw error;}return result;
 }
}

function lawSearchDetails(){
 const unavailable=lawSearch.rejected.filter(r=>['timeout','service_unavailable'].includes(r.reason));
 const excluded=lawSearch.rejected.filter(r=>!['timeout','service_unavailable'].includes(r.reason));
 return [[unavailable,'조회하지 못한 법령'],[excluded,'공식 검증에서 제외된 제안']].filter(([rows])=>rows.length).map(([rows,label])=>`<details><summary>${label} ${rows.length}건</summary>${rows.map(r=>`<p>${safe(r.law||'법령명 없는 AI 제안')} · ${safe(r.message)}</p>`).join('')}</details>`).join('');
}
function lawSearchPanel(){
 return `<section class="panel law-search-panel"><div class="panelhead"><div><h2>개인정보별로 적용할 근거를 선택하세요</h2></div></div><p>AI가 법령을 검토하여 표시합니다. 담당자가 법령을 검토한 후 적용하세요.<br>직접 추가한 근거는 필요시 AI 검토를 진행할 수 있습니다.</p><div class="actions"><button class="primary" data-ai-law ${lawSearch.busy?'disabled':''}>${lawSearch.busy?'AI가 법령 근거를 찾는 중...':'AI로 적용 근거 찾기'}</button><button data-add-ground>＋ 법령·처리 근거 직접 추가</button>${apiStatus?.demoAvailable?`<label class="field law-mode"><span>검색 방식</span><select data-law-mode ${lawSearch.busy?'disabled':''}><option value="live" ${lawSearch.mode==='live'?'selected':''}>실제 검색</option><option value="demo" ${lawSearch.mode==='demo'?'selected':''}>화면 시연</option></select></label>`:''}</div><p class="notice" role="status">${lawSearch.busy?'AI로 법률 근거로 찾으나, 담당자가 최종 검토하여 반영해야 합니다.':'필요한 항목에만 법령 근거를 적용하세요.'}</p>${lawSearch.mode==='demo'?'<p class="notice">시연 법령은 실제 원문을 확인하지 않아 적용할 수 없습니다.</p>':''}${lawSearch.error?`<div class="info warn" role="alert">${safe(lawSearch.error)}</div>`:''}${lawSearch.note?`<p class="search-summary ${['unavailable','partial'].includes(lawSearch.outcome)?'search-incomplete':'muted'}" role="status">${safe(lawSearch.note)}</p>`:''}${lawSearchDetails()}</section>`;
}
const candidateKey=(candidate,index)=>candidate?._key||lawSearch.version+':'+index;
const candidateIdentity=c=>JSON.stringify([c.type,c.basisCode,c.law,c.article,c.paragraph,c.clause,c.mst,c.excerpt]);
function searchSummary(result,total){
 const summary=result.summary||result.note||(!result.candidates.length?'이번 검색에서 확인된 근거가 없습니다. 법적 근거가 없다는 결론은 아니므로 처리 목적을 구체화하거나 직접 확인해 주세요.':'');
 if(result.counts&&total!==result.candidates.length)return `${summary} 하단에는 이전 검색 결과를 포함해 총 ${total}개의 근거 후보를 표시합니다.`;
 return summary;
}
async function findLaws(){
 if(lawSearch.busy)return;
 const items=entries().map(e=>({name:e.i.name,purpose:e.g.purpose,recipient:e.g.recipient,type:groundType(e),context:lawContext(e),classification:lawClassification(e.i)}));
 const version=++lawSearch.version;
 lawSearch.candidateOpen??={};lawSearch.drafts??={};
 lawSearch.candidates.forEach((candidate,index)=>{candidate._key??=(version-1)+':'+index;lawSearch.candidateOpen[index]=false;});
 if(state.groundDraft?.candidateKey){lawSearch.drafts[state.groundDraft.candidateKey]=structuredClone(state.groundDraft);state.groundDraft=null;}
 Object.assign(lawSearch,{busy:true,error:'',rejected:[],note:'',outcome:null});render();
 try{
  const result=await lawRequest('/api/law/search',{items,demo:lawSearch.mode==='demo'});
  if(version!==lawSearch.version)return;
  for(const resultCandidate of result.candidates){
   const existing=lawSearch.candidates.findIndex(c=>candidateIdentity(c)===candidateIdentity(resultCandidate));
   if(existing>=0){const key=lawSearch.candidates[existing]._key;lawSearch.candidates[existing]={...resultCandidate,_key:key};}
   else{const index=lawSearch.candidates.length;lawSearch.candidates.push({...resultCandidate,_key:version+':'+index});lawSearch.candidateOpen[index]=true;}
  }
  lawSearch.rejected=result.rejected||[];
  lawSearch.outcome=result.outcome||null;
  lawSearch.note=searchSummary(result,lawSearch.candidates.length);
  lawSearch.reviewed=true;
 }catch(error){if(version===lawSearch.version)lawSearch.error=apiErrorMessage(error);}
 finally{if(version===lawSearch.version){lawSearch.busy=false;if(step===3)render();}}
}
function clearAiReview(draft){draft.reviewError='';draft.aiReview=null;draft.reviewContext=null;draft.reviewConfirmed=false;}
function resetLawVerification(draft){clearAiReview(draft);Object.assign(draft,{verified:false,pipaVerified:false,supportVerified:false,pipa:null,support:null,articleExcerpt:'',conditionsConfirmed:false,authorityConfirmed:false,specific:false,sourceUrl:'',verifiedAt:'',effectiveDate:''});}
let aiReviewBusy=false;
let lawPicker={query:'',laws:[],document:null,article:'',paragraph:'',clause:'',loading:false,error:'',hasNext:false,version:0,cursor:null,searchActive:false,failed:false};
function freshLawPicker(){lawPicker={query:'',laws:[],document:null,article:'',paragraph:'',clause:'',loading:false,error:'',hasNext:false,version:lawPicker.version+1,cursor:null,searchActive:false,failed:false};}
function pickerArticle(){return lawPicker.document?.articles.find(a=>a.value===lawPicker.article);}
function pickerClauses(){const a=pickerArticle();return lawPicker.paragraph?a?.paragraphs.find(p=>p.value===lawPicker.paragraph)?.clauses||[]:a?.clauses||[];}
function pickedText(){const a=pickerArticle();return lawPicker.clause?pickerClauses().find(c=>c.value===lawPicker.clause)?.text:lawPicker.paragraph?a?.paragraphs.find(p=>p.value===lawPicker.paragraph)?.text:a?.text;}
function catalogRows(){return lawPicker.laws.map((law,n)=>`<button class="catalog-result" data-catalog-law="${n}" title="${safe(law.law)}" ${lawPicker.loading?'disabled':''}><strong>${safe(law.law)}</strong><small>${safe(law.kind)} · ${safe(law.department)} · 시행일 ${safe(law.effectiveDate)}</small></button>`).join('');}
function catalogFeedback(){
 if(lawPicker.loading)return '법령을 불러오고 있습니다…';
 if(lawPicker.error)return `${safe(lawPicker.error)} <button data-catalog-retry>다시 시도</button>`;
 if(lawPicker.hasNext)return `${Number.isInteger(lawPicker.total)?'전체 '+lawPicker.total+'건':'현재 '+lawPicker.laws.length+'건 · '+(lawPicker.countFailed?'전체 건수 확인 불가':'전체 집계 중')} · 아래로 스크롤하면 더 불러옵니다.`;
 return lawPicker.laws.length?`전체 ${lawPicker.laws.length}건 · 검색 결과의 마지막입니다.`:'검색 결과 0건';
}
function catalogWindow(){return `<div class="catalog-window" style="--catalog-visible:${Math.max(1,Math.min(5,lawPicker.laws.length))}"><div class="catalog-results" tabindex="0" role="region" aria-label="법령 검색 결과" aria-busy="${lawPicker.loading}">${catalogRows()}<div class="catalog-sentinel" aria-hidden="true"></div></div><div class="catalog-feedback" role="status" aria-live="polite">${catalogFeedback()}</div></div>`;}
function updateCatalogWindow(){
 document.querySelectorAll('[data-law-query],[data-catalog-search]').forEach(control=>control.disabled=lawPicker.loading);
 const box=document.querySelector('.catalog-results');if(!box)return;
 const top=box.scrollTop,oldCount=box.querySelectorAll('[data-catalog-law]').length;
 box.setAttribute('aria-busy',String(lawPicker.loading));
 box.querySelectorAll('[data-catalog-law]').forEach(button=>button.disabled=lawPicker.loading);
 if(lawPicker.laws.length>oldCount){
  const holder=document.createElement('div');holder.innerHTML=catalogRows();
  const sentinel=box.querySelector('.catalog-sentinel');
  [...holder.children].slice(oldCount).forEach(node=>box.insertBefore(node,sentinel));
 }
 box.scrollTop=top;
 box.parentElement.style.setProperty('--catalog-visible',Math.max(1,Math.min(5,lawPicker.laws.length)));
 const feedback=document.querySelector('.catalog-feedback');if(feedback)feedback.innerHTML=catalogFeedback();
}
const shortArticle=value=>'제'+value.replace('의','조의')+(value.includes('의')?'':'조');
function lawPickerPanel(draft){
 const a=pickerArticle(),clauses=pickerClauses(),doc=lawPicker.document;
 return `<section class="law-picker"><h4>③ 업무의 구체적인 법령 선택</h4><div class="catalog-search-box"><div class="law-search-controls"><label class="field"><input aria-label="법령 검색어" data-law-query ${lawPicker.missing==='law'?'aria-invalid="true" aria-describedby="missing-law"':''} value="${safe(lawPicker.query)}" placeholder="업무와 관련된 법령 이름" maxlength="100" ${lawPicker.loading?'disabled':''}>${lawPicker.missing==='law'?'<span id="missing-law" class="basic-error">법령을 검색하고 선택해 주세요.</span>':''}</label><button data-catalog-search ${lawPicker.loading?'disabled':''}>법령 검색하기</button></div><p class="catalog-hint">법률·시행령·시행규칙을 먼저 검색합니다. 결과는 5건씩 표시하고, 목록 안에서 아래로 스크롤하면 이어서 불러옵니다.</p>${lawPicker.searchActive?catalogWindow():''}</div>${doc?.referenceOnly?`<div class="info warn">행정규칙은 참고자료입니다. 적용할 상위 법률·시행령·시행규칙을 따로 선택하세요.</div><h4>${safe(doc.law)}</h4><blockquote class="law-excerpt">${safe(doc.text)}</blockquote><a href="${safe(sourceLink(doc.sourceUrl))}" target="_blank" rel="noopener noreferrer">행정규칙 원문 보기 ↗</a>`:doc?`<div class="selected-law"><p class="field-caption">선택한 법령</p><h5>${safe(doc.law)}</h5><div class="law-picker-selects"><label class="field citation-field"><span>조</span><span class="article-select-wrap"><select data-pick-article aria-label="조" ${lawPicker.missing==='article'?'aria-invalid="true" aria-describedby="missing-law"':''}><option value="">선택</option>${doc.articles.map(article=>`<option value="${safe(article.value)}" ${article.value===lawPicker.article?'selected':''}>${safe(shortArticle(article.value))} ${safe(article.title)}</option>`).join('')}</select><span class="article-select-value" aria-hidden="true">${lawPicker.article?safe(shortArticle(lawPicker.article)):'선택'}</span></span>${lawPicker.missing==='article'?'<span id="missing-law" class="basic-error">조문을 선택해 주세요.</span>':''}</label><label class="field citation-field"><span>항</span><select data-pick-paragraph aria-label="항" ${!a?.paragraphs.length?'disabled':''}><option value="">${!a?'조 선택 후':a.paragraphs.length?'전체':'항 없음'}</option>${(a?.paragraphs||[]).map(p=>`<option value="${p.value}" ${p.value===lawPicker.paragraph?'selected':''}>제${p.value}항</option>`).join('')}</select></label><label class="field citation-field"><span>호</span><select data-pick-clause aria-label="호" ${!clauses.length?'disabled':''}><option value="">${!a?'조 선택 후':clauses.length?'전체':a.paragraphs.length&&!lawPicker.paragraph?'항 선택 후':'호 없음'}</option>${clauses.map(c=>`<option value="${c.value}" ${c.value===lawPicker.clause?'selected':''}>${safe(clauseLabel(c.value))}</option>`).join('')}</select></label></div>${a?`<blockquote class="law-excerpt">${safe(pickedText()||a.text)}</blockquote><button data-verify-law ${lawActionBusy?'disabled':''}>선택한 조문 다시 가져오기</button>`:''}</div>`:draft.law?`<p><strong>${safe(cite(draft))}</strong></p><blockquote class="law-excerpt">${safe(draft.excerpt)}</blockquote><button data-verify-law ${lawActionBusy?'disabled':''}>선택한 조문 다시 가져오기</button>`:''}</section>`;
}
async function searchCatalog(_page=1,append=false){
 const draft=state.groundDraft;if(!draft||lawPicker.loading)return;
 const query=document.querySelector('[data-law-query]')?.value.trim()||lawPicker.query.trim();
 const version=++lawPicker.version;Object.assign(lawPicker,{query,error:'',missing:'',loading:true,searchActive:true,failed:false});
 if(!append){lawPicker.laws=[];lawPicker.cursor=null;lawPicker.hasNext=false;lawPicker.total=null;lawPicker.countFailed=false;lawPicker.countVersion=(lawPicker.countVersion||0)+1;render();}else updateCatalogWindow();
 try{
  let rounds=0;const start=Date.now();
  do{
   const result=await lawRequest('/api/law/catalog',{query,cursor:lawPicker.cursor});
   if(version!==lawPicker.version||state.groundDraft!==draft)return;
   const known=new Set(lawPicker.laws.map(l=>`${l.target||'law'}:${l.mst}`));
   for(const law of result.laws)if(!known.has(`${law.target||'law'}:${law.mst}`)){lawPicker.laws.push(law);known.add(`${law.target||'law'}:${law.mst}`);}
   lawPicker.cursor=result.cursor;lawPicker.hasNext=Boolean(result.hasNext&&result.cursor);
   updateCatalogWindow();rounds++;
   if(lawPicker.laws.length>=5||!lawPicker.hasNext)break;
  }while(rounds<4&&Date.now()-start<30000);
  if(!lawPicker.laws.length)lawPicker.error=lawPicker.hasNext?'대상 법령을 찾고 있습니다. 목록에서 아래로 스크롤해 이어서 조회하세요.':'해당 검색어의 결과가 없습니다. 다른 검색어로 찾아보세요.';
 }catch(error){if(version===lawPicker.version){lawPicker.error=apiErrorMessage(error);lawPicker.failed=true;}}
 finally{if(version===lawPicker.version){lawPicker.loading=false;updateCatalogWindow();if(!append&&lawPicker.hasNext)countCatalog();}}
}
async function countCatalog(){
 const picker=lawPicker,query=lawPicker.query,countVersion=lawPicker.countVersion;
 const current=()=>lawPicker===picker&&lawPicker.countVersion===countVersion&&lawPicker.query===query&&lawPicker.searchActive;
 let cursor=null,total=0;
 try{for(let round=0;round<20;round++){
  if(!current())return;
  const result=await lawRequest('/api/law/count',{query,cursor});
  if(!current())return;
  total+=result.count;cursor=result.cursor;
  if(!cursor){lawPicker.total=total;updateCatalogWindow();return;}
 }throw new Error('count limit');}catch{if(current()){lawPicker.countFailed=true;updateCatalogWindow();}}
}
async function selectCatalogLaw(index){
 const draft=state.groundDraft,law=lawPicker.laws[index];if(!draft||!law||lawPicker.loading)return;
 const version=++lawPicker.version;Object.assign(lawPicker,{loading:true,error:'',missing:'',document:null});render();
 try{
  const result=await lawRequest('/api/law/articles',{law:law.law,mst:law.mst,target:law.target||'law'});
  if(version!==lawPicker.version||state.groundDraft!==draft)return;
  Object.assign(lawPicker,{document:result,article:'',paragraph:'',clause:'',laws:[],hasNext:false,searchActive:false,cursor:null});
  clearAiReview(draft);draft.verified=false;draft.conditionsConfirmed=false;draft.authorityConfirmed=false;
  Object.assign(draft,{law:result.referenceOnly?'':result.law,mst:result.mst,article:'',paragraph:'',clause:'',excerpt:'',target:result.referenceOnly?'admrul':'law'});
 }catch(error){if(version===lawPicker.version){lawPicker.error=apiErrorMessage(error);lawPicker.failed=true;}}
 finally{if(version===lawPicker.version){lawPicker.loading=false;if(step===3)render();}}
}
function setPickedCitation(){
 const draft=state.groundDraft,doc=lawPicker.document;if(!draft||!doc||doc.referenceOnly)return;
 clearAiReview(draft);
 Object.assign(draft,{law:doc.law,mst:doc.mst,target:'law',article:lawPicker.article,paragraph:lawPicker.paragraph,clause:lawPicker.clause,excerpt:pickedText()||'',articleExcerpt:pickerArticle()?.text||'',verified:false,conditionsConfirmed:false,authorityConfirmed:false});
 if(lawPicker.article)lawPicker.missing='';
 message='선택한 조문을 표시했습니다. 아래에서 적용할 항목과 요건을 검토하세요.';
 render();
}
async function chooseBasis(code){
 const draft=state.groundDraft;if(!draft)return;
 freshLawPicker();resetLawVerification(draft);Object.assign(draft,{basisCode:code,law:'',article:'',paragraph:'',clause:'',excerpt:'',additionalBasisCodes:[],additionalGrounds:[]});
 if(!code){render();return;}
 draft.ids=draft.ids.filter(id=>applicableEntries(draft).some(({i})=>i.id===id));
 const rule=LawBasis.rules[code];lawActionBusy=true;message='선택한 개인정보 보호법 조항을 확인하고 있습니다.';render();
 try{
  const proof=await lawRequest('/api/law/basis',{basisCode:code,type:draft.type});
  if(state.groundDraft!==draft||draft.basisCode!==code)return;
  Object.assign(draft,{pipa:proof.pipa,pipaParagraph:proof.pipaParagraph,pipaParagraphSegments:proof.pipaParagraph?.paragraphSegments||proof.paragraphSegments,pipaVerified:proof.pipaVerified,support:proof.support,supportVerified:proof.supportVerified});
  if(!rule.needsLaw)Object.assign(draft,{law:proof.law,article:proof.article,paragraph:proof.paragraph,clause:proof.clause,excerpt:proof.excerpt,articleExcerpt:proof.articleExcerpt,sourceUrl:proof.sourceUrl,verified:true});
  message=rule.needsLaw?'':'적용할 항목과 법령의 요건을 확인하세요.';
 }catch(error){if(state.groundDraft===draft)message=apiErrorMessage(error);}
 finally{lawActionBusy=false;if(step===3)render();}
}
function basisEditor(draft){
 const rule=LawBasis.rules[draft.basisCode];
 return `<section class="basis-selection"><h4>② 개인정보 보호법의 처리 근거 선택</h4><label class="field"><span>동의 외의 처리 근거</span><select data-basis-code ${lawActionBusy?'disabled':''}><option value="">먼저 근거를 선택하세요</option>${draftOptions(draft).map(([code,r])=>`<option value="${code}" ${draft.basisCode===code?'selected':''}>${safe(r.label)} (${safe(r.pipa)})</option>`).join('')}</select></label>${rule&&draft.pipa?`<details class="pipa-original"><summary>원문 보기</summary><blockquote class="law-excerpt">${candidateExcerpt({...draft.pipa,paragraphExcerpt:draft.pipaParagraph?.excerpt,paragraphSegments:draft.pipaParagraphSegments})}</blockquote></details>`:''}${['legitimate','provisionLegitimate'].includes(draft.basisCode)?'<p class="legitimate-warning" role="note">개인정보처리자의 정당한 이익이 정보주체의 권리보다 명백히 우선한다는 점은 개인정보처리자가 직접 입증해야 합니다. 필요성·관련성·합리적 범위를 검토하고 입증 자료를 보관하세요.</p>':''}</section>`;
}
function selectedReviewItems(draft){return applicableEntries(draft).filter(({i})=>draft.ids.includes(i.id)).map(e=>({id:e.i.id,name:e.i.name,purpose:e.g.purpose,recipient:e.g.recipient,type:groundType(e),context:lawContext(e),classification:lawClassification(e.i)}));}
function reviewSnapshot(draft){return JSON.stringify({basisCode:draft.basisCode,type:draft.type,law:draft.law,article:draft.article,paragraph:draft.paragraph,clause:draft.clause,mst:draft.mst,additionalBasisCodes:additionalCodes(draft),items:selectedReviewItems(draft).sort((a,b)=>a.id.localeCompare(b.id))});}
// Official text the server verified and signed today; sent back on apply so it need not be fetched again.
function keepSignedProof(draft,proof){if(proof?.proofToken){const {signedProof:_,...copy}=proof;draft.signedProof=structuredClone(copy);}return draft;}
function citationRequest(draft){return {type:draft.type,basisCode:draft.basisCode,law:draft.law,article:draft.article,paragraph:draft.paragraph,clause:draft.clause,mst:draft.mst,target:draft.target||'law',additionalBasisCodes:additionalCodes(draft)};}
function hasCurrentReview(draft){return Boolean(draft.aiReview?.canApply&&draft.aiReview.token&&draft.reviewContext===reviewSnapshot(draft));}
function reviewPanel(draft){
 if(draft.candidateKey)return '';
 const review=draft.aiReview;
 const labels={possible:'검토상 적용 가능',needs_information:'추가 확인 필요',not_supported:'적용 권장하지 않음'};
 return `<section class="ai-review-panel"><h4>AI 검토(필요 시 진행)</h4><p>선택한 항목의 처리 목적과 공식 조문을 대조합니다. AI는 틀릴 수 있으므로, 담당자의 최종 확인이 필요합니다.</p><button class="optional-review" data-ai-review ${lawActionBusy?'disabled':''}>${aiReviewBusy?'<span class="review-spinner" aria-hidden="true"></span> AI 검토 중…':review?'다시 AI 검토':'AI 검토'}</button>${draft.reviewError?`<p class="notice" role="alert">${safe(draft.reviewError)}</p>`:''}${review?`<div class="ai-review-result"><h5>AI 검토 결과</h5><p>${safe(review.summary)}</p><ul>${review.items.map(item=>`<li><div><strong>${safe(item.name)}</strong><span class="pill ${item.verdict==='possible'?'':'pending'}">${labels[item.verdict]||'추가 확인 필요'}</span></div><p>${safe(item.explanation)}</p>${item.checks?.length?`<ul>${item.checks.map(check=>`<li>${safe(check)}</li>`).join('')}</ul>`:''}</li>`).join('')}</ul>${!review.canApply?'<p class="notice">AI 의견은 참고사항입니다. 적용을 권장하지 않는 의견이어도 담당자가 법령과 적용 요건을 확인한 후 등록할 수 있습니다.</p>':'<p class="muted">검토 후 항목이나 근거를 바꾸면 기존 AI 검토 결과는 초기화됩니다. 아래 요건 확인 후 적용하세요.</p>'}</div>`:''}</section>`;
}
function additionalGroundOptions(draft){
 const rule=LawBasis.rules[draft.basisCode];if(!rule?.needsLaw||rule.effect!=='notice'||!draft.ids.length)return '';
 const codes=['sensitiveLaw','uniqueLaw'].filter(code=>draft.ids.some(id=>LawBasis.rules[code].supplement===lawClassification(getItem(id))));
 return codes.length?`<fieldset class="additional-grounds"><legend>같은 법령으로 함께 확인할 별도 허용 근거</legend>${codes.map(code=>checkbox(LawBasis.rules[code].pipa+' · '+LawBasis.rules[code].label,`data-extra-basis="${code}"`,additionalCodes(draft).includes(code))).join('')}</fieldset>`:'';
}
function groundItemStatus(e){return LawBasis.notice(e.i.bases,lawContext(e),lawClassification(e.i))?'적용 완료 · 고지사항':rnn(e.i.name)?'법령상 허용 근거 필요 · 동의 불가':'동의서 유지';}
function draftScope(draft){
 const rule=LawBasis.rules[draft.basisCode];if(!rule)return '';
 const confirmResident=requiresResidentConfirmation(draft),showConfirmations=draft.candidateKey||rule.needsLaw||confirmResident;
 return `<section class="application-scope"><h4>④ 적용할 개인정보 항목 선택</h4><p>적용할 항목만 체크하세요. 체크하지 않은 항목에는 적용하지 않습니다.</p><fieldset><legend>${safe(groundTypes[draft.type])}</legend>${`<label class="scope-select-all"><input type="checkbox" data-scope-all ${applicableEntries(draft).length&&applicableEntries(draft).every(({i})=>draft.ids.includes(i.id))?'checked':''}>전체선택</label>`}${applicableEntries(draft).map(({i})=>`<label class="scope-option"><input type="checkbox" data-scope="${i.id}" ${draft.ids.includes(i.id)?'checked':''}><span><b>${safe(i.name)}</b><small>${rnn(i.name)?'주민등록번호 · 동의 불가':kind(i)==='general'?(i.required?'일반 개인정보(필수)':'일반 개인정보(선택)'):categoryNames[kind(i)]}</small></span></label>`).join('')}</fieldset>${additionalGroundOptions(draft)}${reviewPanel(draft)}${showConfirmations?`<div class="review-confirmations"><h4>⑤ 담당자 확인</h4>${draft.candidateKey?checkbox(rule.conditionsText||'선택한 근거의 요건과 이 업무의 처리 목적·범위를 확인했습니다.','data-law-conditions',draft.conditionsConfirmed):''}${rule.needsLaw?checkbox('이 개별 법령 조문이 선택 항목의 수집·이용·제공을 구체적으로 요구하거나 허용하는지 확인했습니다.','data-law-authority',draft.authorityConfirmed):''}${confirmResident?checkbox('주민등록번호의 구체적인 처리 허용 요건을 확인했습니다.','data-specific',draft.specific):''}</div>`:''}<p class="notice" id="ground-status" role="status">${safe(message)}</p><div class="actions"><button class="primary" data-adopt-ground ${lawActionBusy?'disabled':''}>${lawActionBusy?'확인 중…':'근거 적용'}</button><button data-cancel-ground>적용하지 않고 닫기</button></div></section>`;
}
function validateGroundCitation(draft,rule){
 if(!rule.needsLaw||draft.law&&draft.article&&!LawBasis.isPipa(draft.law)&&draft.target!=='admrul')return true;
 if(draft.candidateKey){
  feedback('업무에 적용할 구체적인 법령 조문을 선택해 주세요.');
  return false;
 }
 const hasLaw=lawPicker.document&&!lawPicker.document.referenceOnly&&draft.law&&!LawBasis.isPipa(draft.law)&&draft.target!=='admrul';
 lawPicker.missing=hasLaw?'article':'law';
 message='';
 render();
 document.querySelector(hasLaw?'[data-pick-article]':'[data-law-query]')?.focus();
 return false;
}
async function reviewGround(){
 const draft=state.groundDraft,rule=LawBasis.rules[draft?.basisCode];if(!draft||!rule||lawActionBusy||draft.candidateKey)return;
 if(!validateGroundCitation(draft,rule))return;
 if(!draft.ids.length){feedback('AI가 검토할 개인정보 항목을 먼저 체크하세요.');return;}
 clearAiReview(draft);const snapshot=reviewSnapshot(draft);lawActionBusy=true;aiReviewBusy=true;message='공식 조문과 선택 항목을 AI가 검토하고 있습니다.';render();
 try{
  const result=await lawRequest('/api/law/review',{...citationRequest(draft),items:selectedReviewItems(draft)});
  if(state.groundDraft!==draft||reviewSnapshot(draft)!==snapshot){message='검토 중 항목이나 근거가 바뀌었습니다. 변경한 내용으로 다시 검토하세요.';return;}
  Object.assign(draft,result.candidate);keepSignedProof(draft,result.candidate);draft.aiReview=result.review;draft.reviewContext=reviewSnapshot(draft);lawSearch.reviewed=true;
  message='AI 의견을 참고하여 담당자가 최종 판단하세요. 검토 의견과 관계없이 요건 확인 후 적용할 수 있습니다.';
 }catch(error){if(state.groundDraft===draft){draft.reviewError=apiErrorMessage(error);message='';}}
 finally{aiReviewBusy=false;lawActionBusy=false;if(step===3)render();}
}
function candidateExcerpt(record){
 const segments=record.paragraphSegments;
 if(record.paragraph&&segments?.length)return segments.map(part=>{const text=(part.label&&!part.text.startsWith(part.label)?part.label+' ':'')+part.text;return part.clause&&part.clause===record.clause?`<strong class="selected-clause">${safe(text)}</strong>`:safe(text);}).join('\n');
 const text=record.paragraph?(record.paragraphExcerpt||record.pipaParagraph?.excerpt||record.articleExcerpt||record.excerpt):(record.articleExcerpt||record.excerpt);
 const selected=record.clause?record.excerpt:'';
 const offset=selected&&text.indexOf(selected)===text.lastIndexOf(selected)?text.indexOf(selected):-1;
 return offset<0?safe(text):safe(text.slice(0,offset))+`<strong class="selected-clause">${safe(selected)}</strong>`+safe(text.slice(offset+selected.length));
}
function candidateSource(record){
 const isPipa=LawBasis.isPipa(record.law);
 const rule=LawBasis.rules[record.basisCode];
 return `${!isPipa?`${rule?.pipa!==record.cite?`<p class="source-citation">${safe(rule?.pipa)}</p>`:''}<p class="candidate-citation"><strong>${safe(record.cite||cite(record))}</strong></p><p class="candidate-reason">${safe(record.reason)}</p>`:''}<details class="source-disclosure"><summary>전문 보기</summary><blockquote class="law-excerpt">${candidateExcerpt(record)}</blockquote><a href="${safe(sourceLink(record.sourceUrl))}" target="_blank" rel="noopener noreferrer">법령 원문 보기 ↗</a></details>${['legitimate','provisionLegitimate'].includes(record.basisCode)?'<p class="legitimate-warning" role="note">정당한 이익이 정보주체의 권리보다 명백히 우선한다는 점은 개인정보처리자가 직접 입증해야 합니다.</p>':''}`;
}
function groundEditor(draft,inline=false){
 if(inline&&draft.candidateKey)return `<div class="candidate-editor ground-editor">${candidateSource(draft)}${draftScope(draft)}</div>`;
 const content=`<label class="field"><span class="privacy-type-label">① 처리 상황</span><select data-ground-type ${lawActionBusy?'disabled':''}>${Object.entries(groundTypes).map(([type,label])=>`<option value="${type}" ${!groundEntries(type).length?'disabled':''} ${draft.type===type?'selected':''}>${label}</option>`).join('')}</select></label>${basisEditor(draft)}${LawBasis.rules[draft.basisCode]?.needsLaw?lawPickerPanel(draft):''}${draftScope(draft)}${!draft.basisCode?`<p class="notice" role="status">${safe(message)}</p>`:''}`;
 if(inline)return `<div class="candidate-editor ground-editor">${content}</div>`;
 return `<details class="panel ground-editor manual-ground" ${editorOpen?'open':''}><summary>법령·처리 근거 추가</summary><div class="ground-form">${content}</div></details>`;
}
function categoryGrounds(type,label){
 const list=groundEntries(type);if(!list.length)return '';
 const saved=state.grounds.filter(b=>b.type===type&&!b.bundleSupplement&&!lawSearch.candidates.some((c,n)=>b.candidateKey===candidateKey(c,n)));
 const grouped=new Map();for(const b of saved){const key=groundDisplayKey(b);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(b);}
 const candidates=lawSearch.candidates.map((c,n)=>({c,n,key:candidateKey(c,n)})).filter(({c,n,key})=>c.type===type);
 const activeKeys=new Set(state.grounds.filter(b=>b.type===type&&b.candidateKey).map(b=>b.candidateKey));
 if(state.groundDraft?.type===type&&state.groundDraft.candidateKey)activeKeys.add(state.groundDraft.candidateKey);
 const available=candidates.filter(({n})=>!lawSearch.hidden?.includes(n));
 const visible=available.filter(({key})=>!activeKeys.size||activeKeys.has(key)||lawSearch.showAlternatives?.[type]);
 const alternativeCount=available.length-visible.length;
 return `<section class="panel ground-category" data-ground-category="${type}"><h2>${label}</h2>${groundPurpose(list)}<div class="actions applied-law-actions">${[...new Map(state.grounds.filter(b=>b.type===type&&!b.bundleSupplement).map(b=>[groundDisplayKey(b),b])).values()].map(b=>`<button data-edit-ground="${b.id}">적용 법령 수정 · ${safe(b.cite)}</button>`).join('')}</div><div class="category-items">${list.map(e=>`<div class="row"><b>${safe(e.i.name)}</b><span class="pill ${LawBasis.notice(e.i.bases,lawContext(e),lawClassification(e.i))?'':rnn(e.i.name)?'blocked':'pending'}">${groundItemStatus(e)}</span></div>`).join('')}</div>${[...grouped.values()].map(records=>{records=[...records].sort((x,y)=>Boolean(x.applicationPending)-Boolean(y.applicationPending));const b=records[0],ids=[...new Set(records.flatMap(r=>r.ids))],pending=records.filter(r=>r.applicationPending).length,label=!pending?'적용한 근거':pending===records.length?'입력한 근거 · 적용 요건 추가 확인':'적용한 근거 · 일부 항목 적용 요건 추가 확인';return `<details class="basis applied-basis"><summary>${label}: ${safe(b.cite||cite(b))}</summary><p>적용 항목: ${ids.map(id=>safe(getItem(id)?.name)).join(', ')}</p><p>${safe(LawBasis.rules[b.basisCode]?.pipa)} (법령 근거)</p><blockquote class="law-excerpt">${safe(records.find(r=>r.excerpt)?.excerpt||b.excerpt)}</blockquote>${records.map(r=>`${records.length>1?`<p>${r.applicationPending?'적용 요건 추가 확인':'적용 완료'}: ${r.ids.map(id=>safe(getItem(id)?.name)).join(', ')}</p>`:''}<div class="actions"><button data-edit-ground="${r.id}">적용 항목·근거 수정</button><button class="danger cancel-law" data-remove-ground="${r.id}">이 근거 적용 취소</button></div>`).join('')}</details>`;}).join('')}${candidates.length?`<details class="law-options-group" data-law-group="${type}" ${lawSearch.groupOpen?.[type]===false?'':'open'}><summary>검토할 법령 ${visible.length}개</summary><div class="law-options-children">`:''}${visible.map(({c,n,key})=>{
 const selected=state.groundDraft?.candidateKey===key;
 const applied=state.grounds.find(b=>b.candidateKey===key);
 const folded=lawSearch.dismissed?.includes(n);
 const isOpen=lawSearch.candidateOpen?.[n]??(!applied&&!folded);
 return `<details class="law-result candidate-block" data-candidate="${n}" ${isOpen?'open':''}><summary><span class="candidate-title">${LawBasis.isPipa(c.law)?safe(c.cite||cite(c)):`${safe(c.law)} · ${safe(LawBasis.rules[c.basisCode]?.label||'처리 근거')}`}</span>${applied||folded||!c.verified?`<span class="pill ${folded?'pending':''}">${applied?'적용됨 · '+applied.ids.map(id=>safe(getItem(id)?.name)).join(', '):folded?'선택 안함 · 다시 선택 가능':'미검증 시연'}</span>`:''}</summary><div class="candidate-body">${selected?groundEditor(state.groundDraft,true):`${candidateSource(applied||c)}${applied?`<p>적용 항목: ${applied.ids.map(id=>safe(getItem(id)?.name)).join(', ')}</p>`:''}<div class="actions"><button class="primary" data-use-law="${n}" ${lawActionBusy?'disabled':''}>${applied?'적용 항목·근거 다시 검토':'이 법령 선택'}</button><button data-dismiss-law="${n}">이 법령 선택 안함</button>${applied?`<button class="danger cancel-law" data-remove-ground="${applied.id}">이 근거 적용 취소</button>`:''}</div>`}</div></details>`;
 }).join('')}${candidates.length?`</div>${alternativeCount?`<button class="other-laws" data-show-laws="${type}">다른 법령 보기 (${alternativeCount}개)</button>`:''}</details>`:''}</section>`;
}
function grounds(){
 const draft=state.groundDraft;
 return `${lawSearchPanel()}${draft&&!draft.candidateKey?groundEditor(draft):''}${Object.entries(groundTypes).map(([type,label])=>categoryGrounds(type,label)).join('')}${unresolvedRnn().length?'<div class="info warn rrn-notice"><div><strong id="rrn-block">주민등록번호 근거를 추가로 확인하세요.</strong><p>수집·제공의 일반 근거와 제24조의2의 구체적인 처리 허용 근거를 모두 적용해야 다음 단계로 진행할 수 있습니다.</p></div></div>':''}`;
}
function syncGrounds(){
 const active=new Set(entries().map(({i})=>i.id));state.grounds=state.grounds.map(b=>({...b,ids:b.ids.filter(key=>active.has(key))})).filter(b=>b.ids.length);
 for(const {i} of entries())i.bases=state.grounds.filter(b=>b.ids.includes(i.id));
 // An item the law requires to be processed (a legal basis is applied) is a required item.
 for(const e of entries())if(e.key!=='marketing'&&!e.i.required&&LawBasis.notice(e.i.bases,lawContext(e),lawClassification(e.i)))changeRequired(e.i,true);
}
function saveGround(){
 const draft=state.groundDraft,rule=LawBasis.rules[draft?.basisCode];if(!rule)return;
 const ids=applicableEntries(draft).map(({i})=>i.id).filter(id=>draft.ids.includes(id));
 if(!ids.length){feedback('적용할 항목을 하나 이상 체크하세요.');return;}
 if(!draftOptions(draft).some(([code])=>code===draft.basisCode)||!draft.verified||!draft.pipaVerified||rule.support&&!draft.supportVerified){feedback('근거의 조문 확인이 완료되지 않았습니다. 근거를 다시 선택해 주세요.');return;}
 if(rule.needsLaw&&(LawBasis.isPipa(draft.law)||draft.target==='admrul'||!draft.authorityConfirmed)){feedback('이 업무의 구체적인 법률·시행령·시행규칙 조문과 처리 허용 요건을 확인하세요.');return;}
 if(draft.candidateKey&&!draft.conditionsConfirmed){feedback('법령의 적용 요건을 확인하세요.');return;}
 if(requiresResidentConfirmation(draft)&&!draft.specific){feedback('주민등록번호의 구체적 처리 허용 요건을 확인하세요.');return;}
 const bundleId=draft.bundleId||id();
 const saved={...draft,bundleId,applicationPending:false,conditionsConfirmed:draft.candidateKey?draft.conditionsConfirmed:true,ids,id:draft.editId||id(),cite:cite(draft),specific:requiresResidentConfirmation(draft)&&draft.specific};
 if(draft.candidateKey){lawSearch.showAlternatives??={};lawSearch.showAlternatives[draft.type]=false;const n=lawSearch.candidates.findIndex((c,index)=>candidateKey(c,index)===draft.candidateKey);lawSearch.candidateOpen??={};if(n>=0)lawSearch.candidateOpen[n]=false;if(lawSearch.drafts)delete lawSearch.drafts[draft.candidateKey];}
 const additions=(draft.additionalGrounds||[]).map(proof=>({...saved,...proof,id:id(),bundleId,bundleSupplement:true,ids:ids.filter(key=>lawClassification(getItem(key))===LawBasis.rules[proof.basisCode].supplement),conditionsConfirmed:true,specific:proof.basisCode==='residentLaw'&&draft.specific})).filter(b=>b.ids.length);
 // Replace only this ground, plus the supplements it re-saves; other grounds sharing the bundle stay.
 const prior=state.grounds.find(b=>b.id===saved.id),resaves=additions.length||prior?.additionalGrounds?.length;
 state.grounds=[...state.grounds.filter(b=>b.id!==saved.id&&!(draft.bundleId&&resaves&&b.bundleSupplement&&b.bundleId===draft.bundleId)),saved,...additions];state.groundDraft=null;editorOpen=false;state.edits={};syncGrounds();lawSearch.reviewed=true;message='선택한 항목에 근거를 적용했습니다.';render();
}
async function applyGround(){
 const draft=state.groundDraft,rule=LawBasis.rules[draft?.basisCode];if(!draft||!rule||lawActionBusy)return;
 if(!validateGroundCitation(draft,rule))return;
 if(!draft.ids.length){feedback('적용할 개인정보 항목을 먼저 체크하세요.');return;}
 if(draft.candidateKey&&!draft.conditionsConfirmed||rule.needsLaw&&!draft.authorityConfirmed){feedback('해당 근거의 적용 요건을 확인하세요.');return;}
 if(requiresResidentConfirmation(draft)&&!draft.specific){feedback('주민등록번호의 구체적 처리 허용 요건을 확인하세요.');return;}
 const snapshot=JSON.stringify(draft);lawActionBusy=true;message='선택한 근거를 확인하여 적용하고 있습니다.';render();
 try{
  const actual=await lawRequest('/api/law/apply',{...citationRequest(draft),items:selectedReviewItems(draft),reviewToken:hasCurrentReview(draft)?draft.aiReview.token:undefined,...(draft.signedProof?.proofToken?{proof:draft.signedProof,proofToken:draft.signedProof.proofToken}:{})});
  if(state.groundDraft!==draft||JSON.stringify(draft)!==snapshot){message='검토 내용이 바뀌었습니다. 변경된 내용으로 다시 적용하세요.';return;}
  Object.assign(draft,actual);saveGround();
 }catch(error){if(state.groundDraft===draft){if(error.status===409)clearAiReview(draft);message=apiErrorMessage(error);}}
 finally{lawActionBusy=false;if(step===3)render();}
}
async function verifyGround(){
 const draft=state.groundDraft;if(!draft?.article||lawActionBusy)return;
 clearAiReview(draft);const snapshot=JSON.stringify(draft);lawActionBusy=true;message='선택한 조문을 다시 불러오고 있습니다.';render();
 try{
  const actual=await lawRequest('/api/law/verify',citationRequest(draft));
  if(state.groundDraft!==draft||JSON.stringify(draft)!==snapshot)return;
  Object.assign(draft,actual);keepSignedProof(draft,actual);lawSearch.reviewed=true;message='선택한 조문을 다시 가져왔습니다. 적용 항목과 요건을 검토하세요.';
 }catch(error){if(state.groundDraft===draft)message=apiErrorMessage(error);}
 finally{lawActionBusy=false;if(step===3)render();}
}

function sections(){
 const map=new Map();
 for(const {key,g,i} of entries()){
  const isRnn=rnn(i.name);
  if(isRnn&&!LawBasis.notice(i.bases,lawContext({key,g,i}),'rnn')) continue;
  const classification=key==='collect'?(isRnn?'rnn':kind(i)):'mixed';
  const required=key==='marketing'?'선택':key==='collect'?(i.required?'필수':'선택'):'공통';
  const basis=LawBasis.notice(i.bases,lawContext({key,g,i}),isRnn?'rnn':kind(i))?'notice':'consent';
  const k=[basis,key,classification,required].join('.');
  if(!map.has(k)) map.set(k,{k,basis,key,g,classification,required,items:[]});
  map.get(k).items.push(i);
 }
 const groupOrder=s=>s.key==='collect'?({general:0,sensitive:2,unique:4,rnn:4}[s.classification]+(s.required==='선택'?1:0)):{extra:6,provide:7,marketing:8}[s.key];
 return [...map.values()].sort((a,b)=>groupOrder(a)-groupOrder(b)||Number(b.required==='필수')-Number(a.required==='필수'));
}
const consentSections = () => sections().filter(s=>s.basis==='consent');
const hasConsent = () => consentSections().length>0;
const consentDetails = () => {
 const rows=consentSections();
 const purposes=[...new Set(rows.map(s=>s.g.purpose.trim()).filter(Boolean))];
 const provides=rows.some(s=>s.key==='provide');
 const uses=rows.some(s=>s.key!=='provide');
 return {
  purpose:purposes.join(' 및 ')||'업무 처리',
  action:provides?(uses?'수집·이용·제공':'제공'):'수집·이용'
 };
};
const withParticle = (text,consonant,vowel) => {
 const last=text.charCodeAt(text.length-1);
 if(last>=0xac00&&last<=0xd7a3)return text+((last-0xac00)%28?consonant:vowel);
 return text+consonant+'('+vowel+')';
};
function shortPurpose(value){
 const text=String(value||'').replace(/\s+/g,' ').trim();
 const main=text.split(/(?:을|를)\s*위한|\s+및\s+|[,;\n]/)[0].replace(/\s*(?:신청 접수|신청접수|접수 및.*|및.*)$/,'').trim();
 return main.length<=28?main:(main.split(' ').slice(0,4).join(' ').slice(0,28)||'업무 처리');
}
const suggestedTitle = () => {
 if(!hasConsent())return '개인정보 처리 고지서';
 const {purpose,action}=consentDetails();
 return withParticle(shortPurpose(state.titlePurpose&&purpose===state.groups.collect.purpose?state.titlePurpose:purpose),'을','를')+' 위한 개인정보 '+action+' 동의서';
};
const noticeReviewText = '처리 목적 및 개인정보 항목 등 처리 내용을 확인해주시기 바랍니다.';
const defaultIntro = () => {
 if(!hasConsent()){
  const text=noticeIntroduction(sections().filter(row=>row.basis==='notice'));
  return [text,noticeReviewText].filter(Boolean).join(' ');
 }
 const {purpose,action}=consentDetails();
 const agency=withParticle(state.agency.trim()||'기관명','은','는');
 return `${agency} ${withParticle(purpose,'을','를')} 위하여 아래와 같이 개인정보를 ${action}하고자 합니다. 내용을 자세히 확인하신 후 동의 여부를 결정하여 주시기 바랍니다.`;
};
const sectionTitle = s => documentCategory(s);
const refusalSections = () => sections().filter(s=>s.basis==='consent'||s.classification==='rnn');
const refusalText = (s,editable) => {
 const saved=state.refusals[s.k]?.trim(),custom=s.required==='선택'&&saved&&!isDefaultRefusal(s,saved),text=custom?saved.replace(/^(?:동의하지\s*않는\s*경우|동의를\s*거부할\s*경우)\s*,?\s*/,''):saved&&!isDefaultRefusal(s,saved)?saved:defaultRefusal(s);
 return documentField(sectionTitle(s)+' 동의 거부 시 불이익','refusals.'+s.k,text,editable,'doc-refusal-text');
};
// The marker keeps its trailing space so wrapped lines start right after "※ " (hanging indent).
const note = text => `<p class="doc-note"><span class="doc-note-marker" aria-hidden="true">※ </span><span>${text}</span></p>`;
const defaultRefusal=s=>s.required==='선택'?'동의하지 않아도 불이익이 없습니다.':'서비스를 받을 수 없습니다.';
// Earlier drafts stored the previous optional-consent default; treat it as the default too.
const legacyOptionalRefusal='동의를 거부해도 불이익이 없습니다.';
const isDefaultRefusal=(s,text)=>text===defaultRefusal(s)||s.required==='선택'&&text===legacyOptionalRefusal;
// Optional consent: default "…거부할 권리가 있습니다. 동의하지 않아도 불이익이 없습니다.",
// edited "…거부할 권리가 있습니다. 동의하지 않는 경우 (입력 내용)".
// The refusal note opens with the right to refuse for this section, e.g. "[필수] 위와 같이 개인정보를 수집·이용하는데 동의를 거부할 권리가 있습니다."
const refusalSubject = s => s.key==='collect'?(s.classification==='sensitive'?'민감정보를 수집·이용':['unique','rnn'].includes(s.classification)?'고유식별정보를 수집·이용':'개인정보를 수집·이용'):s.key==='extra'?'개인정보를 목적 외로 이용':s.key==='provide'?(s.g.outside?'개인정보를 목적 외로 제공':'개인정보를 제3자에게 제공'):'홍보 또는 마케팅 관련 개인정보를 수집·이용';
// Required/optional tags only where the section has that choice; unique identifiers are always required and carry no tag.
const refusalTag = s => s.key==='collect'&&['general','sensitive'].includes(s.classification)?'['+s.required+'] ':'';
const refusalPrefix = s => {const right=`${refusalTag(s)}위와 같이 ${refusalSubject(s)}하는데 동의를 거부할 권리가 있습니다. `;if(s.required==='선택'){const saved=state.refusals[s.k]?.trim();return right+(saved&&!isDefaultRefusal(s,saved)?'동의하지 않는 경우 ':'');}return right+'그러나 동의를 거부할 경우 ';};
const documentField = (label,path,value,editable,className='') => `<span class="doc-text ${className}" ${editable?`contenteditable="plaintext-only" role="textbox" aria-label="${safe(label)}" data-document-field="${path}"`:''}>${safe(value)}</span>`;
const editableText = (label,key,value,editable) => `<span class="doc-text" ${editable?`contenteditable="plaintext-only" role="textbox" aria-label="${safe(label)}" data-edit="${key}"`:''}>${safe(state.edits[key]??value)}</span>`;
const noticeBasisText=item=>[...new Set((item.bases||[]).filter(b=>LawBasis.rules[b.basisCode]?.effect!=='consent').map(b=>[...new Set([LawBasis.rules[b.basisCode]?.pipa,b.cite].filter(Boolean))].join(' · ')))].join(' / ');
const documentCategory=s=>s.key==='extra'?'목적 외 이용':s.key==='provide'?(s.g.outside?'목적 외 제3자 제공':'제3자 제공'):s.key==='marketing'?'홍보 또는 마케팅 관련 개인정보':s.classification==='general'?(s.required==='필수'?'일반 개인정보(필수)':'일반 개인정보(선택)'):s.classification==='sensitive'?(s.required==='필수'?'민감정보(필수)':'민감정보(선택)'):s.classification==='rnn'?'고유식별정보(주민등록번호)':categoryNames[s.classification];
const choiceQuestion=s=>s.key==='marketing'?'[선택] 홍보 또는 마케팅 관련 개인정보의 수집·이용에 동의하십니까?':safe(refusalTag(s)+(s.key==='collect'&&s.classification==='general'?'일반 개인정보':s.key==='collect'&&s.classification==='sensitive'?'민감정보':documentCategory(s)))+(s.key==='collect'?'의 수집·이용':'')+'에 동의하십니까?';
const importantText=text=>`<strong class="doc-important">${text}</strong>`;
function categoryTable(rows,editable){
 const first=rows[0],provider=first.key==='provide';
 const conditionCell=(row,index,key,important=false)=>{
  const value=s=>String(state.edits[s.k+'.'+key]??s.g[key]??'').trim();
  if(index&&value(row)===value(rows[index-1]))return '';
  let end=index+1;while(end<rows.length&&value(row)===value(rows[end]))end++;
  const keys=rows.slice(index,end).map(s=>s.k+'.'+key);
  const text=editableText({purpose:'이용 목적',period:'보유 및 이용기간',recipient:'제공받는 자'}[key],keys[0],row.g[key],editable);
  return `<td data-merge-keys="${safe(JSON.stringify(keys))}"${end-index>1?` rowspan="${end-index}"`:''}>${important?importantText(text):text}</td>`;
 };
 return `<article class="doc-category" data-document-category="${safe([first.key,first.classification,first.classification==='general'?first.required:''].join('.'))}"><h3><span class="doc-text">${safe(first.key==='marketing'?'홍보 또는 마케팅 관련 개인정보(선택)':first.key==='collect'&&first.classification==='general'?'일반 개인정보':first.key==='collect'&&first.classification==='sensitive'?'민감정보':documentCategory(first))}</span></h3><table class="doc-table ${first.key==='collect'&&first.classification==='general'||rows.length>1?'doc-table-split':''}"><thead><tr>${first.key==='collect'&&first.classification==='general'||rows.length>1?'<th scope="col">구분</th>':''}${provider?'<th scope="col">제공받는 자</th>':''}<th scope="col">개인정보 항목</th><th scope="col">${provider?'제공받는 자의 이용 목적':'이용 목적'}</th><th scope="col">보유 및 이용기간</th></tr></thead><tbody>${rows.map((row,index)=>{const items=row.classification==='mixed'?row.items.map(i=>{const name=`<span class="doc-text">${safe(i.name)}</span>`;return kind(i)==='general'&&!rnn(i.name)?name:importantText(name);}).join(', '):`<span class="doc-text">${safe(row.items.map(i=>i.name).join(', '))}</span>`;return `<tr class="doc-consent-row" data-consent-row="${row.k}">${first.key==='collect'&&first.classification==='general'||rows.length>1?`<th scope="row">${row.required}</th>`:''}${provider?conditionCell(row,index,'recipient',true):''}<td data-consent-items="${row.k}">${['general','mixed'].includes(row.classification)?items:importantText(items)}</td>${conditionCell(row,index,'purpose',provider)}${conditionCell(row,index,'period',true)}</tr>`;}).join('')}</tbody></table>${rows.map(s=>`<div class="doc-consent" data-consent-section="${s.k}">${note(refusalPrefix(s)+refusalText(s,editable))}</div>`).join('')}${rows.filter(s=>s.key==='marketing').map(s=>`<p class="doc-marketing"><strong>${editableText('마케팅 안내',s.k+'.marketing','제공하신 연락처로 마케팅 안내나 홍보 연락을 받을 수 있습니다.',editable)}</strong></p>`).join('')}<div class="doc-choices">${rows.map(s=>`<p class="doc-choice" data-consent-choice="${s.k}"><span class="doc-text">▶ ${choiceQuestion(s)}</span><strong>□ 동의　 □ 미동의</strong></p>`).join('')}</div></article>`;
}
function noticeIntroduction(rows){
 const citationsByAction=new Map();
 for(const {key,g,items} of rows){
  const action=key==='provide'?(g.outside?'목적 외로 제공합니다':'제3자에게 제공합니다'):key==='extra'?'목적 외로 이용합니다':'수집·이용합니다';
  for(const i of items)for(const basis of i.bases||[]){
   const rule=LawBasis.rules[basis.basisCode];
   if(!rule?.pipa||!LawBasis.valid(basis,lawContext({key,g,i})))continue;
   if(rule.effect!=='notice'&&(rule.supplement!==lawClassification(i)||rule.supplement==='rnn'&&!basis.specific))continue;
   if(!citationsByAction.has(action))citationsByAction.set(action,new Set());
   citationsByAction.get(action).add(rule.pipa);
  }
 }
 return [...citationsByAction].map(([action,citations],index)=>{
  const verb=index===citationsByAction.size-1?action+'.':action.replace(/합니다$/,'하고');
  return `${LawBasis.compactCites([...citations])}에 따라 동의없이 개인정보를 ${verb}`;
 }).join(', ');
}
function noticeTable(sections,editable){
 const first=sections[0],provider=sections.some(s=>s.key==='provide'),mixed=new Set(sections.map(s=>s.key+Boolean(s.g.outside))).size>1,grouped=new Map();
 for(const s of sections)for(const i of s.items){
  const values=Object.fromEntries(['purpose','period','recipient'].map(k=>[k,state.edits[i.id+'.'+k]??s.g[k]??'']));
  const basis=LawBasis.compactCites([...new Set((i.bases||[]).filter(b=>LawBasis.rules[b.basisCode]?.effect!=='consent').map(b=>b.cite))].sort());
  const context=s.key==='provide'&&s.g.outside?'목적 외 제3자 제공':groupNames[s.key];
  const key=JSON.stringify([values,basis,context]);
  if(!grouped.has(key))grouped.set(key,{values,basis,context,items:[]});grouped.get(key).items.push(i);
 }
 const rows=[...grouped.values()];
 const cell=(row,index,key)=>{
  const value=r=>key==='basis'?r.basis:r.values[key];
  if(index&&value(row)===value(rows[index-1]))return '';
  let end=index+1;while(end<rows.length&&value(row)===value(rows[end]))end++;
  const keys=key==='basis'?[]:rows.slice(index,end).flatMap(r=>r.items.map(i=>i.id+'.'+key));
  const text=key==='basis'?safe(row.basis):editableText({purpose:'처리 목적',period:'보유 및 이용기간',recipient:'제공받는 자'}[key],keys[0],value(row),editable);
  return `<td${keys.length?` data-merge-keys="${safe(JSON.stringify(keys))}"`:''}${end-index>1?` rowspan="${end-index}"`:''}>${key==='period'?importantText(text):text}</td>`;
 };
 return `<article class="doc-notice" data-document-category="notice.${first.key}"><table class="doc-table"><thead><tr>${mixed?'<th>처리 구분</th>':''}${provider?'<th>제공받는 자</th>':''}<th>개인정보 항목</th><th>처리 목적</th><th>보유 및 이용기간</th><th>법적 근거</th></tr></thead><tbody>${rows.map((row,index)=>`<tr class="doc-notice-row">${mixed?`<td>${safe(row.context)}</td>`:''}${provider?cell(row,index,'recipient'):''}<td>${row.items.map(i=>{const text=`<span class="doc-text">${safe(i.name)}</span>`;return kind(i)==='general'&&!rnn(i.name)?text:importantText(text);}).join(', ')}</td>${cell(row,index,'purpose')}${cell(row,index,'period')}${cell(row,index,'basis')}</tr>`).join('')}</tbody></table></article>`;
}
const signatureLine = '_'.repeat(24);
function signatureBlock(editable){
 return `<article class="sign"><p class="signature-date"><span class="doc-text">　　　　년　　 월　　 일</span></p><p><span class="doc-text">정보주체:</span> <span class="signature-line">${signatureLine}</span> (서명)</p>${state.child?`<p class="guardian-heading"><strong><span class="doc-text">만 14세 미만 아동의 법정대리인 동의</span></strong></p><p>${editableText('법정대리인 표시','signature.guardian','법정대리인:',editable)} <span class="signature-line">${signatureLine}</span> (서명)</p><p class="guardian-relationship">${editableText('법정대리인 관계 표시','signature.relationship','아동과의 관계:',editable)} <span class="signature-line relationship-line">${'_'.repeat(16)}</span></p>`:''}</article>`;
}
function documentHTML(editable=false){
 const rows=sections();if(!rows.length)return '';
 const consentGroups=new Map(),noticeGroups=new Map();
 for(const row of rows){const consent=row.basis==='consent',groups=consent?consentGroups:noticeGroups;const key=consent?[row.key,row.classification].join('.'):[row.key,Boolean(row.g.outside)].join('.');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
 const title=state.previewFields?.title?state.title:state.title.trim()||suggestedTitle();
 const intro=state.previewFields?.intro?state.intro:state.intro.trim()||defaultIntro();
 const noticeRows=[...noticeGroups.values()].flat();
 const noticeBody=noticeRows.length?noticeTable(noticeRows,editable):'';
 const noticeText=consentGroups.size?noticeIntroduction(noticeRows):'';
 return `<section class="doc"><h1>${documentField('문서 제목','title',title,editable)}</h1><p class="doc-intro">${documentField('제목 아래 안내사항','intro',intro,editable)}</p>${[...consentGroups.values()].map(group=>categoryTable(group,editable)).join('')}${noticeRows.length?(consentGroups.size?`<section class="notice-section"><h3 class="doc-notice-heading"><span class="doc-text">고지사항</span></h3>${noticeText?`<p class="doc-notice-intro">${safe(noticeText)}</p>`:''}${noticeBody}</section>`:noticeBody):''}${consentGroups.size?signatureBlock(editable):''}<p class="doc-agency"><strong>${documentField('기관명','agency',state.agency|| (editable?'':'기관명'),editable)} 귀중</strong></p></section>`;
}
function previewControls(editing,top=false){
 return `<nav class="a4-page-nav ${top?'a4-nav-top':''}" aria-label="미리보기 ${top?'상단':'하단'} 쪽 이동" ${editing?'hidden':''}><button data-preview-move="-1" disabled>← 이전 쪽</button><output class="a4-page-counter" aria-live="polite">1 / 1쪽</output><button data-preview-move="1" disabled>다음 쪽 →</button>${top?'<span class="preview-zoom"><button data-preview-zoom="-0.1" aria-label="미리보기 축소">−</button><output class="preview-zoom-value">100%</output><button data-preview-zoom="0.1" aria-label="미리보기 확대">＋</button><button data-preview-zoom="fit">가로 맞춤</button></span>':''}</nav>`;
}
function previewMarkup(html,editing=false){
 return `<p class="a4-preview-status muted" role="status">${editing?'색과 점선으로 표시한 부분을 직접 수정할 수 있습니다. 저장하면 A4 쪽 미리보기가 갱신됩니다.':'A4 미리보기를 준비하고 있습니다…'}</p>${previewControls(editing,true)}<div class="a4-document-frame" role="region" aria-label="A4 문서 쪽 미리보기" data-zoom="1" hidden></div>${previewControls(editing)}<div id="preview-docs" class="document-source" ${editing?'':'hidden'}>${html}</div>`;
}

let a4PreviewVersion=0,a4PreviewTimer,pdfViewer,a4PreviewCache,a4PreviewPage=1;
const warmPdfPreview=()=>{import('./pdf-export.js').then(m=>m.preparePdf()).catch(()=>{});pdfViewer??=import('./export-assets/pdfjs.min.js').catch(error=>{pdfViewer=null;throw error;});pdfViewer.catch(()=>{});};
let consentDividerObserver;
function alignConsentDividers(){
 consentDividerObserver?.disconnect();
 consentDividerObserver=new ResizeObserver(()=>{
  for(const category of document.querySelectorAll('#preview-docs .doc-category')){
   const table=category.querySelector('.doc-table'),last=table?.querySelector('thead th:last-child');
   if(!last||!table.getBoundingClientRect().width)continue;
   const answer=last.getBoundingClientRect().width;
   for(const choice of category.querySelectorAll('.doc-choice'))choice.style.gridTemplateColumns=`minmax(0,1fr) ${answer}px`;
  }
 });
 for(const table of document.querySelectorAll('#preview-docs .doc-category .doc-table'))consentDividerObserver.observe(table);
}
function scheduleA4Preview(){
 alignConsentDividers();
 clearTimeout(a4PreviewTimer);const version=++a4PreviewVersion;
 const frame=document.querySelector('.a4-document-frame'),status=document.querySelector('.a4-preview-status');
 if(!frame||step===4&&documentEditing)return;
 // Keep the previous pages on screen while the new PDF is built, then swap all pages at once (no blank flash).
 const showPages=pages=>{frame.replaceChildren(...pages);frame.hidden=false;frame.dataset.pages=pages.length;status.textContent='A4 · 총 '+pages.length+'쪽';document.querySelector('#preview-docs').hidden=true;showA4Page(a4PreviewPage);};
 if(!frame.querySelector('.a4-paper')&&a4PreviewCache?.pages?.length)showPages(a4PreviewCache.pages);
 // First build: hold an empty A4 sheet of the final size so the PDF pages replace it without a jump.
 if(!frame.querySelector('.a4-paper')){const sheet=document.createElement('section');sheet.className='a4-paper a4-placeholder';sheet.setAttribute('aria-hidden','true');sheet.innerHTML='<p class="a4-page-label">1쪽</p><div class="a4-placeholder-sheet"><span class="review-spinner"></span></div>';frame.replaceChildren(sheet);frame.hidden=false;document.querySelector('#preview-docs').hidden=true;fitA4Page();}
 // Typing: wait for a short pause before rebuilding the PDF.
 const delay=frame.querySelector('.a4-paper:not(.a4-placeholder)')?600:0;
 a4PreviewTimer=setTimeout(async()=>{
  let documentPdf,loadingTask;
  try{
   const body=exportBody(),key=body.innerHTML;
   if(a4PreviewCache?.key===key){showPages(a4PreviewCache.pages);return;}
   const blob=await (await import('./pdf-export.js')).createPdf(body,documentTableGrid);
   const viewer=await (pdfViewer??=import('./export-assets/pdfjs.min.js').catch(error=>{pdfViewer=null;throw error;}));
   if(version!==a4PreviewVersion||!frame.isConnected)return;
   viewer.GlobalWorkerOptions.workerSrc=new URL('/export-assets/pdfjs-worker.min.js',location.origin).href;
   loadingTask=viewer.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false,useWasm:false});documentPdf=await loadingTask.promise;
   const pages=[];
   for(let n=1;n<=documentPdf.numPages;n++){
    if(version!==a4PreviewVersion||!frame.isConnected)return;
    const page=await documentPdf.getPage(n),viewport=page.getViewport({scale:1.5}),paper=document.createElement('section');
    paper.className='a4-paper';paper.hidden=n!==1;paper.setAttribute('aria-label','문서 '+n+'쪽');
    const label=document.createElement('p');label.className='a4-page-label';label.textContent=n+' / '+documentPdf.numPages+'쪽';paper.append(label);
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.setAttribute('aria-hidden','true');paper.append(canvas);
    await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
    const accessible=document.createElement('div');accessible.className='a4-page-text';accessible.textContent=(await page.getTextContent()).items.map(i=>i.str).join(' ');paper.append(accessible);pages.push(paper);
   }
   if(version!==a4PreviewVersion||!frame.isConnected)return;
   a4PreviewCache={key,pages};showPages(pages);
  }catch{if(version===a4PreviewVersion&&frame.isConnected){status.textContent='A4 미리보기를 만들지 못했습니다. 문서 내용을 확인한 뒤 다시 시도해 주세요.';document.querySelector('#preview-docs').hidden=false;frame.hidden=true;frame.querySelector('.a4-placeholder')?.remove();}}
  finally{await loadingTask?.destroy().catch(()=>{});}
 },delay);
}

function fitA4Page(){
 const frame=document.querySelector('.a4-document-frame'),paper=frame?.querySelector('.a4-paper:not([hidden])');if(!paper)return;
 const zoom=Number(frame.dataset.zoom)||1;frame.classList.toggle('preview-magnified',zoom>1);
 const width=Math.max(1,frame.clientWidth-24)*zoom;paper.style.width=width+'px';
 document.querySelectorAll('.preview-zoom-value').forEach(n=>n.textContent=Math.round(zoom*100)+'%');
}

function showA4Page(page){
 const frame=document.querySelector('.a4-document-frame');if(!frame)return;
 const pages=[...frame.querySelectorAll('.a4-paper')];page=Math.max(1,Math.min(pages.length,page));if(!pages.length)return;
 pages.forEach((paper,n)=>paper.hidden=n+1!==page);frame.dataset.currentPage=page;a4PreviewPage=page;
 document.querySelectorAll('.a4-page-counter').forEach(n=>n.textContent=page+' / '+pages.length+'쪽');
 document.querySelectorAll('[data-preview-move="-1"]').forEach(n=>n.disabled=page===1);document.querySelectorAll('[data-preview-move="1"]').forEach(n=>n.disabled=page===pages.length);
 fitA4Page();
}
window.addEventListener('resize',fitA4Page);

function ensureOutputDefaults(){
 const previous=state.outputDefaults||{};
 const next={title:suggestedTitle(),intro:defaultIntro()};
 for(const key of ['title','intro'])if(!state.previewFields?.[key]&&(!state[key]?.trim()||state[key]===previous[key]))state[key]=next[key];
 for(const row of refusalSections())if(state.refusals[row.k]===undefined||state.refusals[row.k]===legacyOptionalRefusal&&row.required==='선택')state.refusals[row.k]=defaultRefusal(row);
 state.outputDefaults=next;
}
// Step 4 lets people switch consent items between required and optional without going back to step 1.
// Items processed under a legal basis are not listed: they need no consent, so required/optional does not apply.
let consentRequiredOpen=false,refusalPanelOpen=true;
function consentRequiredPanel(){
 // Grouped by processing type and kind so the same item name (e.g. 성명) is never ambiguous.
 const rows=entries().filter(e=>hasRequiredChoice(e.key)&&['general','sensitive'].includes(lawClassification(e.i))&&!LawBasis.notice(e.i.bases,lawContext(e),lawClassification(e.i)));
 if(!rows.length)return '';
 // Three headings are enough: general collection, sensitive collection, and use beyond the purpose.
 const sections=[['개인정보 수집·이용',e=>e.key==='collect'&&lawClassification(e.i)==='general'],['민감정보',e=>e.key==='collect'&&lawClassification(e.i)==='sensitive'],['목적 외 이용',e=>e.key==='extra']];
 const blocks=sections.map(([title,match])=>{const list=rows.filter(match);return list.length?`<p class="consent-required-heading">${title}</p><div class="consent-required-list">${list.map(e=>`<div class="consent-required-row"><span>${safe(e.i.name)}</span>${requiredSwitch(e.i,title+' '+e.i.name)}</div>`).join('')}</div>`:'';}).filter(Boolean);
 return `<details class="panel consent-required-panel" data-consent-required ${consentRequiredOpen?'open':''}><summary>동의 항목 필수·선택 변경 <span class="muted">(선택)</span></summary><p class="muted">필수·선택을 정하는 동의 항목만 표시합니다. 선택 항목은 동의서에서 따로 동의를 받습니다.</p>${blocks.join('')}</details>`;
}
// Remember whether the panel is open, since each switch change redraws the step.
document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-consent-required]'))consentRequiredOpen=e.target.open;if(e.target.matches?.('[data-refusal-panel]'))refusalPanelOpen=e.target.open;},true);
// General and sensitive collection consents get one block with a 필수/선택 row each, shown only for the rows in this document.
function refusalFields(rows){
 const input=s=>`<textarea data-path="refusals.${s.k.replaceAll('.',':')}" placeholder="해당하는 불이익 또는 안내 내용을 입력하세요." required aria-label="${safe(sectionTitle(s))} 동의 거부 시 불이익">${safe(state.refusals[s.k])}</textarea>`;
 const paired=s=>s.key==='collect'&&['general','sensitive'].includes(s.classification);
 const done=new Set();
 return rows.map(s=>{
  if(!paired(s))return field(sectionTitle(s)+(s.classification==='rnn'?' · 번호 미제공 시 안내':''),'refusals.'+s.k.replaceAll('.',':'),state.refusals[s.k],'해당하는 불이익 또는 안내 내용을 입력하세요.',true,true);
  if(done.has(s.classification))return '';done.add(s.classification);
  const group=rows.filter(r=>paired(r)&&r.classification===s.classification).sort((a,b)=>(a.required==='필수'?0:1)-(b.required==='필수'?0:1));
  return `<fieldset class="refusal-table"><legend>${s.classification==='sensitive'?'민감정보':'일반 개인정보'}${requiredMark}</legend>${group.map(r=>`<label class="refusal-row"><span class="refusal-kind">${r.required}</span>${input(r)}</label>`).join('')}</fieldset>`;
 }).join('');
}
function output(){
 ensureOutputDefaults();
 const rows=hasConsent()?refusalSections():[];
 const docs=documentHTML(documentEditing);
 return `<div class="output-layout"><div class="stack output-settings"><section class="panel stack output-setting"><h2 id="agency-heading">기관명${requiredMark}</h2><div class="field"><input data-path="agency" aria-labelledby="agency-heading" value="${safe(state.agency)}" required></div></section>${state.autoDraft?assistantDraftFields():''}
 ${hasConsent()?`<fieldset class="panel child-choice"><legend>만 14세 미만 아동 대상 여부${requiredMark}</legend><p class="muted">아동 대상이면 동의서에 법정대리인 동의·서명란을 추가합니다.</p><div class="actions"><label class="check"><input type="radio" name="child" required data-child value="yes" ${state.child?'checked':''}> 대상</label><label class="check"><input type="radio" name="child" required data-child value="no" ${state.child===false?'checked':''}> 대상 아님</label></div></fieldset>`:''}
 <details class="panel refusal-panel" data-refusal-panel ${refusalPanelOpen?'open':''}><summary>동의 거부 시 불이익</summary>${rows.length?'<p class="muted">동의를 거부하거나 정보를 제공하지 않았을 때의 영향을 적어 주세요.</p>':''}${rows.length?refusalFields(rows):'<p class="not-applicable">동의를 받아 개인정보를 수집하지 않기 때문에 해당사항 없습니다.</p>'}</details>
 ${consentRequiredPanel()}
</div>
 <section class="panel preview-panel"><div class="panelhead"><h2>문서 미리보기</h2><div class="preview-edit-actions"><button data-toggle-document-edit aria-pressed="${documentEditing}">${documentEditing?'저장하기':'내용 직접 수정하기'}</button><button class="primary" data-finish ${docs?'':'disabled'}>완성하기</button></div></div><p class="notice" id="output-status" role="status"></p>${previewMarkup(docs||'<p>문서에 표시할 항목이 없습니다.</p>',documentEditing)}</section></div>`;
}
function validateDraft(){
 const emptyEdit=Object.entries(state.edits).find(([,value])=>!value.trim());
 const checks=[
  [unresolvedRnn().length,'주민등록번호의 일반 처리 근거와 구체적 허용 근거를 3단계에서 확인해 주세요.','[data-auto-fields]'],
  [state.autoDraft&&Object.entries(state.groups).some(([key,g])=>g.enabled&&(!g.items.some(i=>i.name.trim())||!g.period.trim()||!g.purpose.trim()||key==='provide'&&!g.recipient.trim())),'확인하지 못한 목적·보유기간을 입력해 주세요.','[data-auto-fields]'],
  [!state.title.trim(),'문서 제목을 입력해 주세요.','[data-document-field="title"]'],
  [!state.intro.trim(),'제목 아래 안내사항을 입력해 주세요.','[data-document-field="intro"]'],
  [hasConsent()&&state.child===null,'만 14세 미만 아동 대상 여부를 선택해 주세요.','[data-child]'],
  [emptyEdit,'미리보기에서 비워 둔 내용을 입력해 주세요.',emptyEdit&&`[data-edit="${emptyEdit[0]}"]`]
 ];
 const invalid=checks.find(([failed])=>failed);
 if(!invalid)return true;
 if(invalid[2]&&/^\[data-(?:document-field|edit)=/.test(invalid[2])&&!documentEditing){documentEditing=true;render();}
 feedback(invalid[1]);
 document.querySelector(invalid[2])?.focus();
 return false;
}
function reviewDocument(){
 const rows=sections();
 const consent=rows.filter(row=>row.basis==='consent');
 const notices=rows.filter(row=>row.basis==='notice');
 const html=documentHTML();
 const body=document.createElement('div');
 body.innerHTML=html;
 const missingCell=[...body.querySelectorAll('.doc-table tbody td,.doc-table tbody th')].some(cell=>!cell.textContent.trim());
 const refusalCount=body.querySelectorAll('.doc-consent .doc-note').length,choiceCount=body.querySelectorAll('.doc-choice').length;
 const sharedValue=key=>[...body.querySelectorAll('[data-merge-keys]')].find(cell=>JSON.parse(cell.dataset.mergeKeys).includes(key))?.textContent.trim();
 const audit=consent.map(s=>{
  const scope=[...body.querySelectorAll('[data-consent-section]')].find(n=>n.dataset.consentSection===s.k);
  const items=[...body.querySelectorAll('[data-consent-items]')].find(n=>n.dataset.consentItems===s.k);
  const choice=[...body.querySelectorAll('[data-consent-choice]')].find(n=>n.dataset.consentChoice===s.k)?.textContent||'';
  const checks=[['수집·이용 목적',Boolean(sharedValue(s.k+'.purpose'))],['개인정보 항목',Boolean(items?.textContent.trim())],['보유·이용기간',Boolean(sharedValue(s.k+'.period'))],['동의 거부권',/동의를 거부할 (?:수|권리가) 있습니다/.test(scope?.querySelector('.doc-note')?.textContent||'')],['거부 시 불이익 또는 불이익 없음 안내',Boolean(scope?.querySelector('.doc-refusal-text')?.textContent.trim())]];
  if(s.key==='provide')checks.unshift(['제공받는 자',Boolean(sharedValue(s.k+'.recipient'))]);
  if(s.key==='provide')checks[checks.findIndex(c=>c[0]==='수집·이용 목적')][0]='제공받는 자의 이용 목적';
  checks.push(['독립된 동의·미동의 선택란',choice.includes('□ 동의')&&choice.includes('□ 미동의')]);
  if(s.key==='marketing')checks.push(['홍보·판매 권유 연락 사실',Boolean(scope?.closest('.doc-category')?.querySelector('.doc-marketing')?.textContent.trim())]);
  // Compare the rendered question, including its required/optional prefix and scope name.
  const expectedQuestion=document.createElement('span');expectedQuestion.innerHTML=choiceQuestion(s);
  checks.push(['동의란의 개인정보 구분명 표시',choice.includes(expectedQuestion.textContent)]);
  return {title:documentCategory(s),checks};
 });
 const items=[
  [consent.length?'필수 고지 항목 기재':'고지사항 기재',!missingCell&&refusalCount===consent.length&&audit.every(section=>section.checks.every(([,ok])=>ok))?'적정':'보완 필요',
   '목적, 항목, 보유·이용 기간, 해당 시 제공받는 자, 거부권·불이익 기재 여부를 확인합니다.'],
  ['동의란 구분',!consent.length?'해당 없음':choiceCount===consent.length?'적정':'보완 필요',
   '동의가 필요한 각 구분에 동의·미동의 표시가 있는지 확인합니다.'],
  ['법정대리인 동의란',state.child?(body.querySelector('.guardian-relationship')?'적정':'보완 필요'):'해당 없음',
   '아동 대상인 경우 법정대리인 서명란과 관계 기입란을 확인합니다.'],
  ['법적 근거와 동의 범위의 적정성','담당자 확인 필요',
   notices.length?'채택한 근거가 고지 항목에 실제로 적용되는지 확인해 주세요.':'동의가 필요한 처리 범위와 동의 방법이 적절한지 확인해 주세요.'],
  ['개인정보 보호법 동의 고지 사항','반영','수집·이용 목적, 항목, 보유 및 이용 기간, 동의 거부 권리와 거부 시 불이익을 고지하고, 동의·고지 분리, 수집 항목의 개인정보 유형 구분, 처리 목적별 동의와 중요 내용 강조를 반영했습니다. 개별 업무의 적법성 판단은 담당자 확인이 필요합니다.']
 ];
 if(rows.some(row=>row.classification!=='general'||row.key==='extra'||row.g.outside)){
  items.splice(4,0,['특수 처리 요건','담당자 확인 필요','민감정보, 고유식별정보 또는 목적 외 이용·제공에 해당하는 항목의 처리 요건과 근거를 확인해 주세요.']);
 }
 if(consent.some(row=>row.required==='선택')){
  items.splice(4,0,['선택 동의의 거부에 따른 영향','담당자 확인 필요','입력한 불이익 문구가 선택 동의 거부를 이유로 기본 서비스 제공을 제한하는지 확인해 주세요.']);
 }
 return {html,items,audit};
}
function finalPage(){
 const {items,html,audit=[]}=finalDocument;
 const pill=status=>`<span class="pill ${['적정','확인','해당 없음','반영'].includes(status)?'':'pending'}">${status}</span>`;
 const row=([title,status,description])=>`<li><div><strong>${safe(title)}</strong> ${status==='담당자 확인 필요'?'':pill(status)}</div><p>${safe(description)}</p></li>`;
 const auditBody=choices=>audit.length?audit.map(section=>`<section><h3>${safe(section.title)}</h3><ul>${section.checks.filter(([label])=>/독립된 동의|동의란의/.test(label)===choices).map(([label,ok])=>`<li><label><input type="checkbox" disabled ${ok?'checked':''}>${safe(label)} <span>${ok?'확인':'보완 필요'}</span></label></li>`).join('')}</ul></section>`).join(''):'<p class="not-applicable">동의 항목이 없는 고지서입니다. 동의란 점검은 해당사항 없습니다.</p>';
 const collectionRisk=Object.keys(groupNames).some(key=>collectionRiskFindings(entries().filter(e=>e.key===key)).length);
 const pending=[...items.filter(([,status])=>!['적정','확인','해당 없음','반영'].includes(status)),['과다 수집 가능성',collectionRisk?'담당자 확인 필요':'확인',collectionRisk?'수집 목적에 비해 과다 수집 가능성이 있습니다. 항목의 필요성은 담당자가 최종 판단해 주세요.':'간단한 점검에서 과다 수집 가능성이 적습니다. 목적에 필요한 항목인지 담당자가 최종 확인해 주세요.']];
 return `<div class="title final-title"><div><h1 tabindex="-1">최종본</h1><p>최종본을 확인하고 저장하거나 인쇄하세요.</p></div><button data-new-consent>새 동의서 만들기</button></div>
 <div class="final-layout"><section class="panel final-review" aria-labelledby="final-review-title"><h2 id="final-review-title">최종 점검 결과</h2>
 <p class="muted">자동 점검은 기재 여부를 확인합니다. 법적 근거와 동의 범위의 적정성은 담당자가 확인해 주세요.</p>
 <details class="human-review" open><summary><strong>담당자가 확인할 사항</strong></summary><ul>${pending.map(([title,status,description],index)=>`<li><label class="human-check"><input type="checkbox" aria-label="${safe(title)} 담당자 확인"><strong>${safe(title)}</strong></label><p>${safe(description)}</p></li>`).join('')}</ul></details>
 <details class="review-checks" data-audit-kind="fields"><summary><span class="review-check-title"><strong>${items[0][0]}</strong><span class="review-toggle" aria-hidden="true"></span>${pill(items[0][1])}</span><span class="review-check-description">${items[0][2]}</span></summary><div class="consent-audit">${auditBody(false)}</div></details>
 <details class="review-checks" data-audit-kind="choices"><summary><span class="review-check-title"><strong>동의란 구분</strong><span class="review-toggle" aria-hidden="true"></span>${pill(items[1][1])}</span><span class="review-check-description">${items[1][2]}</span></summary><div class="choice-audit">${auditBody(true)}</div></details>
 <ul>${items.slice(2).filter(([,status])=>['적정','확인','반영'].includes(status)).map(row).join('')}</ul><a href="${reference}" target="_blank" rel="noopener">개인정보 보호법 원문</a><ul class="not-applicable-review">${items.slice(2).filter(([,status])=>status==='해당 없음').map(row).join('')}</ul></section>
 <section class="panel preview-panel final-preview"><div class="panelhead"><h2>A4 최종본</h2></div><div class="actions export"><button data-go="4">← 문서 수정</button><button data-pdf>PDF 저장</button><button data-hwpx>한글(HWPX) 저장</button><button class="primary" data-print>즉시 인쇄</button></div><p class="notice" id="output-status" role="status"></p>${previewMarkup(html)}</section></div>`;
}

function refreshPreview(){
 if(step===4)ensureOutputDefaults();
 const preview=document.querySelector('#preview-docs');
 if(preview){const html=documentHTML(documentEditing);preview.innerHTML=html;document.querySelectorAll('[data-finish]').forEach(button=>button.disabled=!html);scheduleA4Preview();}
}

function render(){
 for(const g of Object.values(state.groups)){g.items.forEach(enforceRequired);sortRequired(g);}
 const before=new Map([...document.querySelectorAll('[data-item-row]')].map(n=>[n.dataset.itemRow,n.getBoundingClientRect()]));
 // Rows live in containers (a processing type, and in step 2 a column). Only containers whose items changed animate,
 // so a column growing taller does not set rows in other sections moving.
 const rowContainer=n=>(n.dataset.itemGroup||'')+'|'+(n.closest('[data-drop-category]')?.dataset.dropCategory||'');
 const containerOrder=()=>{const m=new Map();for(const n of document.querySelectorAll('[data-item-row]')){const k=rowContainer(n);m.set(k,(m.get(k)||'')+n.dataset.itemRow+',');}return m;};
 const orderBefore=containerOrder();
 if(step<4){clearTimeout(a4PreviewTimer);a4PreviewVersion++;}
 document.querySelector('#homeNav').toggleAttribute('aria-current',step===0);
 document.querySelector('#workNav').toggleAttribute('aria-current',step!==0&&step!==-2);
 document.querySelector('#guideNav').toggleAttribute('aria-current',step===-2);
 // The guide keeps #guide in the address so a reload stays on it; any other screen drops it.
 if(step!==-2&&location.hash.startsWith('#guide'))history.replaceState(null,'',location.pathname+location.search);
 if(step>=1&&step<=5)lastDraftStep=step;scheduleDraftSave();
 if(step===-2){app.innerHTML=guidePage();observeGuide();return;}
 if(step===-1){app.innerHTML=assistantHTML();observeWorkChat();return;}
 if(!step){app.innerHTML=home();return;}
 if(step===5){app.innerHTML=finalPage();scheduleA4Preview();return;}
 const body=(step===1&&state.quickNote?`<div class="info"><p>${safe(state.quickNote)}</p></div>`:'')+[basics,classify,grounds,output][step-1]();
 app.innerHTML=`<div class="trail"><button data-go="0">홈</button> / 문서 작성</div><div class="title"><h1>${labels[step-1]}</h1><p>${descriptions[step-1]}</p></div><nav class="stepper" aria-label="작성 단계">${labels.map((name,n)=>`<button data-go="${n+1}" ${step===n+1?'aria-current="step"':''} ${n+1>reached||(n===3&&unresolvedRnn().length)?'disabled':''}><span class="stepnum">${String(n+1).padStart(2,'0')}</span>${name}</button>`).join('')}</nav><div class="workspace"><div class="stack">${body}<div class="notice" id="message" role="status">${safe(step===3&&state.groundDraft?'':message)}</div><div class="bar"><button data-go="${step-1}">← ${step===1?'홈으로':'이전 단계'}</button>${step<4?`<button class="primary" data-next ${step===3&&unresolvedRnn().length?'disabled aria-describedby="rrn-block"':''}>${step===2?'분류 확정 후 다음':step===3?'문서 작성으로':'다음 단계'} →</button>`:''}</div></div></div>`;
 const selectAll=document.querySelector('[data-scope-all]');if(selectAll){const checks=[...document.querySelectorAll('[data-scope]')];selectAll.indeterminate=checks.some(c=>c.checked)&&checks.some(c=>!c.checked);}
 if(step===1&&basicsChecked)showBasicsIssues();
 if(step===3)warmPdfPreview();
 if(step===4)scheduleA4Preview();
 const orderAfter=containerOrder(),changed=new Set([...orderAfter.keys()].filter(k=>orderBefore.get(k)!==orderAfter.get(k)));
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const node of document.querySelectorAll('[data-item-row]')){const old=before.get(node.dataset.itemRow);if(!old||!changed.has(rowContainer(node)))continue;const now=node.getBoundingClientRect(),x=old.left-now.left,y=old.top-now.top;if(Math.abs(x)+Math.abs(y)>1)node.animate([{transform:`translate(${x}px,${y}px)`,backgroundColor:'var(--wash)'},{transform:'translate(0,0)',backgroundColor:'transparent'}],{duration:320,easing:'cubic-bezier(.2,.7,.2,1)'});}
}

function contextualRisk({g,i}){
 const purpose=g.purpose.trim(), name=i.name;
 if(!purpose)return '';
 if(/강사료|자문료|원천징수|지급명세서|수당|대금/.test(purpose)&&kind(i)==='sensitive')return '지급·세무 처리에 이 민감정보가 필요한지 확인하세요.';
 if(/예약|출석|수강|교육|행사|설문|만족도|뉴스레터|홍보|마케팅/.test(purpose)&&!/진료기록|의료행위|원천징수|지급명세서|세무|보험청구|보험 청구/.test(purpose)){
  if(kind(i)==='unique')return '예약·참여·안내 목적에 고유식별정보가 필요한지, 별도 법령 근거가 있는지 확인하세요.';
  if(kind(i)==='sensitive'&&!/건강관리|치료|진료|상담/.test(purpose))return '참여·안내 목적에 이 민감정보가 필요한지 확인하세요.';
  if(/계좌|은행명|예금주|생년월일|성별|주소/.test(name)&&!/배송|우편|환불|지급|입금|연령|생일/.test(purpose))return '안내·참여 목적에 이 항목까지 필요한지 확인하고 수집 범위를 줄일 수 있는지 검토하세요.';
 }
 if(/추첨|응모|경품|이벤트|선물|증정|회원\s*가입|계정\s*(생성|등록)|뉴스레터|홍보/.test(purpose)&&(kind(i)==='sensitive'||/질병|진단|병력|건강|장애|복약|상담/.test(name)))return '현재 목적에서 건강 관련 항목이 필요한지 확인하세요. 참가자 선정에 쓰지 않는다면 제외를 검토하세요.';
 if(/추첨|응모|경품|이벤트|선물|증정|회원\s*가입|계정\s*(생성|등록)|뉴스레터|홍보|출석|만족도/.test(purpose)&&rnn(name))return '현재 목적에 주민등록번호가 필요한지 확인하세요. 별도의 처리 근거도 확인해야 합니다.';
 if(/회원\s*가입|계정\s*(생성|등록)|추첨|응모|경품|이벤트|선물|증정|뉴스레터|홍보/.test(purpose)&&kind(i)==='unique')return '현재 목적에 고유식별정보가 필요한지 담당자가 확인하세요.';
 if(/회원\s*가입|뉴스레터|홍보|만족도/.test(purpose)&&/계좌|상세주소|신분증/.test(name))return '현재 목적에 꼭 필요한 항목인지 확인하고 수집 범위를 줄일 수 있는지 검토하세요.';
 return '';
}
function collectionRiskFindings(rows){
 const findings=rows.map(e=>({name:e.i.name,reason:contextualRisk(e)})).filter(f=>f.reason);
 const counts=new Map();for(const {i} of rows){const key=itemNameKey(standardItemName(i.name));counts.set(key,(counts.get(key)||0)+1);}
 for(const [name,count] of counts)if(count>1)findings.push({name:rows.find(e=>itemNameKey(standardItemName(e.i.name))===name).i.name,reason:`같은 항목이 ${count}번 추가되어 있습니다. 중복 수집인지 확인하세요.`});
 const contacts=rows.filter(({i})=>/전화|연락처|이메일|팩스/.test(i.name));
 if(contacts.length>=3)findings.push({name:contacts.map(({i})=>i.name).join(', '),reason:'연락 수단을 여러 개 수집하고 있습니다. 모두 필요한지 또는 하나만 선택할 수 있는지 확인하세요.'});
 if(counts.size>=8)findings.push({name:`수집 항목 ${counts.size}종`,reason:'수집 범위가 넓습니다. 각 항목의 필요성과 선택 수집 여부를 다시 확인하세요. 항목 수만으로 과다 수집이 확정되는 것은 아닙니다.'});
 return findings;
}
function itemCollectionRisk(item){
 const group=Object.values(state.groups).find(g=>g.items.includes(item));
 if(!group||!item.name.trim())return false;
 const named=group.items.filter(i=>i.name.trim());
 const name=itemNameKey(standardItemName(item.name));
 const contact=i=>/전화|연락처|이메일|팩스/.test(i.name);
 return Boolean(contextualRisk({g:group,i:item})||named.filter(i=>itemNameKey(standardItemName(i.name))===name).length>1||
  contact(item)&&named.filter(contact).length>=3||new Set(named.map(i=>itemNameKey(standardItemName(i.name)))).size>=8);
}
function refreshItemRiskBadges(){
 if(step!==1)return;
 for(const badge of document.querySelectorAll('[data-item-risk]'))badge.hidden=!itemCollectionRisk(getItem(badge.dataset.itemRisk));
}

async function go(n){
 if(n===5&&!finalDocument)return;
 if(n>=1&&n<=4)finalDocument=null;
 if(step===1&&n>1){if(!validateBasics())return;const previous=state;await checkSensitivity();if(state!==previous||step!==1)return;}
 if(n===4&&unresolvedRnn().length){feedback('주민등록번호의 수집·제공 근거와 제24조의2의 구체적 처리 허용 근거를 모두 확인해 주세요.');return;}
 if(n===2&&!state.groups[tab].enabled)tab=Object.keys(state.groups).find(k=>state.groups[k].enabled)||'collect';
 if(n===1){
  for(const [key,g] of Object.entries(state.groups)){
   if(g.enabled&&!g.items.length)add(key);
  }
 }
 if(n===3&&lawSearch.inputSnapshot===undefined)lawSearch.inputSnapshot=lawInputSnapshot();
 basicsChecked=false;
 step=n;reached=Math.max(reached,Math.min(n,4));message='';render();window.scrollTo(0,0);
 if(n===1)scheduleSensitivity();
 if(n===3&&!apiStatus)readApiStatus().then(()=>{if(step===3)render();}).catch(error=>{lawSearch.error=apiErrorMessage(error);if(step===3)render();});
 if(n){const h=app.querySelector('.title h1');h.tabIndex=-1;h.focus({preventScroll:true});}
}
function feedback(text){
 message=text;
 const status=document.querySelector('#ground-status, #output-status')||document.querySelector('#message');
 if(status)status.textContent=text;
}
function lawInputSnapshot(){
 return JSON.stringify(entries().map(e=>({group:e.key,id:e.i.id,name:e.i.name,classification:entryClass(e),purpose:e.g.purpose,period:e.g.period,recipient:e.g.recipient,outside:e.g.outside})).sort((a,b)=>a.id.localeCompare(b.id)));
}
function invalidateItems(items){
 const inputSnapshot=lawInputSnapshot();
 const hasBaseline=lawSearch.inputSnapshot!==undefined;
 if(hasBaseline&&lawSearch.inputSnapshot===inputSnapshot)return;
 const keys=new Set(items.map(i=>i.id));
 lawSearch={busy:false,candidates:[],error:'',note:lawSearch.reviewed?'입력 내용이 바뀌었습니다. 법령을 다시 검색하세요.':'',mode:lawSearch.mode,rejected:[],version:lawSearch.version+1,reviewed:lawSearch.reviewed,...(hasBaseline?{inputSnapshot}:{})};
 state.grounds=state.grounds.map(b=>({...b,ids:b.ids.filter(key=>!keys.has(key))})).filter(b=>b.ids.length);
 if(state.groundDraft)state.groundDraft=null;
 state.edits={};reached=Math.min(reached,step);
 syncGrounds();
}
function add(key,name='',required=false,draft=state){
 const normalized=standardItemName(name);
 const i={id:id(),name:normalized,required:rnn(normalized)||key!=='marketing'&&required};draft.groups[key].items.push(i);return i;
}

const quickDialog = document.querySelector('#quick-create');
const quickForm = quickDialog.querySelector('.quick-create-form');
const quickAiForm = quickDialog.querySelector('[data-work-home]');
function showQuickMethod(method,focus=true){
 if(method!=='template'){quickRequest++;resetQuickLookup();}
 quickDialog.querySelector('.quick-methods').hidden=method!=='choose';
 quickForm.hidden=method!=='template';
 quickAiForm.hidden=method!=='ai';
 quickDialog.querySelector('h2').textContent={choose:'빠른 생성',template:'자주 쓰는 동의서',ai:'AI와 대화하며 작성'}[method];
 if(focus)(method==='choose'?quickDialog.querySelector('[data-quick-method="template"]'):method==='ai'?quickAiForm.elements.business:quickForm.elements.template).focus();
}
function openQuickCreate(method='choose'){
 quickForm.reset();quickAiForm.reset();quickPreview.hidden=true;
 quickDialog.showModal();showQuickMethod(method);warmPdfPreview();
}
const quickPreview = quickDialog.querySelector('#quick-preview');
const quickApply = quickForm.querySelector('[type="submit"]');
let quickRequest=0;
function resetQuickLookup(){
 quickForm.elements.template.disabled=false;quickPreview.inert=false;
 quickApply.removeAttribute('aria-busy');
 quickApply.textContent='이 양식으로 시작';quickApply.disabled=!quickForm.elements.template.value;
}
quickDialog.addEventListener('close',()=>{if(!quickDialog.open){quickRequest++;resetQuickLookup();}});
const quickOptions = ['공통 업무','의료기관 업무'].map(audience=>
 `<optgroup label="${audience}">${quickTemplates.map((template,index)=>
  (template.audience||'공통 업무')===audience?`<option value="${index}">${safe(template.title)}</option>`:''
 ).join('')}</optgroup>`
).join('');
quickForm.querySelector('select').insertAdjacentHTML('beforeend',quickOptions);
function updateQuickPreview(){
 const template = quickTemplates[quickForm.elements.template.value];
 quickPreview.hidden = !template;
 quickApply.disabled = !template;
 if(template){
  quickPreview.querySelector('[data-quick-title]').value = template.title;
  quickPreview.querySelector('[data-quick-purpose]').value = template.purpose;
  quickPreview.querySelector('[data-quick-items]').value = template.items.join(', ');
  quickPreview.querySelector('[data-quick-period]').value = template.period ?? '';
  quickPreview.querySelector('[data-quick-note]').textContent = template.note;
 }
}
quickForm.elements.template.addEventListener('change',updateQuickPreview);
quickForm.addEventListener('submit',async e=>{
 e.preventDefault();
 const template = quickTemplates[quickForm.elements.template.value];
 if(!template||quickApply.disabled)return;
 const names=[...new Set(quickPreview.querySelector('[data-quick-items]').value.split(/[,\n]/).map(standardItemName).filter(Boolean))];
 if(!names.length){const input=quickPreview.querySelector('[data-quick-items]');input.setCustomValidity('개인정보 항목을 하나 이상 입력해 주세요.');input.reportValidity();input.setCustomValidity('');return;}
 if(names.length>60){alert('개인정보 항목은 60개 이하로 입력해 주세요.');return;}
 for(const field of quickPreview.querySelectorAll('[required]')){if(!field.value.trim())field.value='';if(!field.reportValidity())return;}
 if((hasDraftChanges()||workSession)&&!confirm('현재 작성 중인 내용을 선택한 양식으로 바꾸시겠습니까? 기존 챗봇 대화와 이 탭에 24시간 보관되는 작성본·최종본도 삭제됩니다.'))return;
 const previous=state,request=++quickRequest,draft=newDraft();let residentChecks=[];
 const stillCurrent=()=>request===quickRequest&&quickDialog.open&&state===previous;
 draft.title=quickPreview.querySelector('[data-quick-title]').value.trim();
 if(draft.title===template.title)draft.outputDefaults={title:draft.title};
 const collect=draft.groups.collect;
 collect.purpose=quickPreview.querySelector('[data-quick-purpose]').value.trim();
 collect.period=quickPreview.querySelector('[data-quick-period]').value.trim();
 draft.quickNote=template.note||'';
 // The template's own items are always required; items the user adds keep the template's default.
 const templateNames=new Set(template.items.map(standardItemName));
 names.forEach(name=>add('collect',name,templateNames.has(name)||template.required===true,draft));
 // Any change to the purpose, items or period gets a legal review, like the templates that always need one.
 const edited=collect.purpose!==template.purpose.trim()||collect.period!==String(template.period??'').trim()||names.length!==templateNames.size||names.some(name=>!templateNames.has(name));
 const reviewItems=template.reviewRequired?collect.items.filter(i=>templateNames.has(i.name)):edited?[...collect.items]:[];
 if(reviewItems.length||collect.items.some(i=>rnn(i.name))){
  quickApply.disabled=true;
  quickForm.elements.template.disabled=true;quickPreview.inert=true;
  quickApply.setAttribute('aria-busy','true');
  quickApply.innerHTML='<span class="review-spinner" aria-hidden="true"></span>개인정보 처리 근거 확인 중…';
  try{
   const plan=await lawRequest('/api/work/plan',workPayload({business:collect.purpose,key:'collect',messages:[],manual:{items:names.join(', '),period:collect.period}},null,true));
   if(!stillCurrent())return;
   const bundleId=id();
   const supplementCodes=['residentLaw','sensitiveLaw','uniqueLaw'];
   for(const proof of [...(plan.grounds||[]),...(plan.proposedGrounds||[])]){
    const rule=LawBasis.rules[proof.basisCode];
    if(!rule||rule.effect==='consent'||!Array.isArray(proof.itemNames))continue;
    const confirmed=new Set(proof.itemNames.map(standardItemName));
    const targets=collect.items.filter(i=>confirmed.has(i.name)&&(!rule.supplement||rule.supplement===(rnn(i.name)?'rnn':kind(i))));
    // Verified general grounds apply to general items at once. Resident numbers and sensitive or
    // unique identifiers keep a not-yet-applied ground so step 3 shows it for confirmation.
    const ready=targets.filter(i=>{const classification=rnn(i.name)?'rnn':kind(i);
     if(classification==='rnn')return !proof.applicationPending&&plan.residentCheck?.status==='confirmed';
     return !proof.applicationPending||!supplementCodes.includes(proof.basisCode)&&classification==='general';});
    const waiting=targets.filter(i=>!ready.includes(i));
    if(ready.length){const specific=proof.basisCode==='residentLaw';const ground={...proof,applicationPending:false,id:id(),bundleId,ids:ready.map(i=>i.id),conditionsConfirmed:true,authorityConfirmed:true,specific,bundleSupplement:specific};if(LawBasis.valid(ground,'collect'))draft.grounds.push(ground);}
    if(waiting.length)draft.grounds.push({...proof,applicationPending:true,id:id(),bundleId,ids:waiting.map(i=>i.id),conditionsConfirmed:false,authorityConfirmed:false,specific:false,bundleSupplement:false});
   }
   residentChecks=plan.residentCheck?.status==='confirmed'?[]:(plan.residentCheck?.checks||[]);
   // Items the user added follow the AI's required/optional judgment for this purpose; template items stay required.
   const judged=new Map([...(plan.items||[]),...(plan.retainedItems||[]),...(plan.suggestedItems||[])].filter(i=>typeof i?.required==='boolean').map(i=>[standardItemName(i.name),i.required]));
   for(const item of collect.items)if(!templateNames.has(item.name)&&!rnn(item.name)&&judged.has(item.name))item.required=judged.get(item.name);
   collect.items=[...collect.items.filter(i=>i.required),...collect.items.filter(i=>!i.required)];
  }catch{
   // Leave unconfirmed items for legal review in the draft.
  }finally{
   if(request===quickRequest)resetQuickLookup();
  }
 }
 if(!stillCurrent())return;
 workSession=null;clearWorkSession();clearSavedDraft();state=draft;syncGrounds();
 lawSearch={busy:false,candidates:[],error:'',note:'',mode:'live',rejected:[],version:lawSearch.version+1};
 freshLawPicker();editorOpen=false;tab='collect';reached=0;documentEditing=false;a4PreviewCache=null;
 quickDialog.close();
 const residentPending=unresolvedRnn().length>0;
 const reviewPending=reviewItems.some(i=>!LawBasis.notice(i.bases,'collect',rnn(i.name)?'rnn':kind(i)));
 if(step===1)step=0;
 lawSearch.inputSnapshot=lawInputSnapshot();
 await go(residentPending?3:4);
 if(residentPending)feedback(draft.grounds.some(g=>g.applicationPending&&g.basisCode==='residentLaw')?'주민등록번호 근거 후보를 입력했습니다. 적용 요건을 확인한 뒤 적용해 주세요.'+(residentChecks.length?' 확인할 내용: '+residentChecks.map(q=>q.split(/\s*O:/)[0]).join(' / '):''):'주민등록번호 처리 근거를 확인하지 못했습니다. 일반 처리 근거와 구체적인 처리 허용 근거를 확인해 주세요.');
 else if(reviewPending)feedback('근거가 확인된 항목만 고지사항에 반영했습니다. 나머지 항목의 처리 근거는 필요할 때 3단계에서 추가로 확인할 수 있습니다.');
});
function showItemNameNotice(previous,current){
 const notice=document.createElement('div');
 notice.textContent='항목명 변경 · '+previous+' → '+current;
 document.querySelector('#item-name-notice').append(notice);
 setTimeout(()=>notice.remove(),4500);
}
function updateItemNameHelp(item){
 document.getElementById('hint-'+item.id).innerHTML=itemNameHelp(item);
}
function commitItemName(input,name=standardItemName(input.value)){
 // Keep the row footprint when blur removes spelling help or replaces the input.
 // Otherwise the document shrinks and browsers clamp the scroll position near its end.
 const row=input.closest('.item-row');
 if(row)row.style.minHeight=row.getBoundingClientRect().height+'px';
 const item=getItem(input.dataset.name);
 const previous=input.value.trim();
 if(item.name!==name){
  item.name=name;delete item.kind;enforceRequired(item);invalidateItems([item]);
 }
 if(previous!==name)showItemNameNotice(previous,name);
 syncRequiredControl(item);updateItemNameHelp(item);scheduleSensitivity();
 if(itemPresetNames.has(name)){
  const picker=input.parentElement.querySelector('[data-item-preset]');
  delete item.manualName;
  picker.value=name;const line=input.closest('.item-input-line');input.remove();line.classList.remove('manual-input-line');
  const trigger=line.querySelector('[data-item-menu]');trigger.innerHTML=safe(name)+' <span aria-hidden="true">⌄</span>';
  for(const option of line.querySelectorAll('[role=option]'))option.setAttribute('aria-selected',String(option.dataset.value===name));
  return trigger;
 }
 input.value=name;
 return input;
}
function setPath(path,value){
 if(path.startsWith('refusals.')){
  const key=path.slice(9).replaceAll(':','.');
  state.refusals[key]=value;return;
 }
 const parts=path.split('.');
 const object=parts.slice(0,-1).reduce((o,k)=>o[k],state);
 if(object[parts.at(-1)]===value)return;
 object[parts.at(-1)]=value;
 if(parts[0]==='groups'){if(parts.at(-1)==='purpose')state.titlePurpose='';invalidateItems(object.items);if(parts.at(-1).includes('Purpose')||parts.at(-1)==='purpose')scheduleSensitivity();}
 if(parts[0]==='groundDraft'&&['law','article','paragraph','clause','excerpt'].includes(parts.at(-1))){resetLawVerification(state.groundDraft);const editor=document.querySelector('.basis-selection');if(editor)editor.outerHTML=basisEditor(state.groundDraft);}
}
document.addEventListener('input',()=>scheduleDraftSave());
document.addEventListener('change',()=>scheduleDraftSave());
document.addEventListener('input',e=>{
 const el=e.target,d=el.dataset;
 if('lawQuery' in d)lawPicker.query=el.value;
 if(d.path&&el.type!=='checkbox')setPath(d.path,el.value);
 if(d.name){
  const i=getItem(d.name);
  i.name=el.value;delete i.kind;syncRequiredControl(i);invalidateItems([i]);
  updateItemNameHelp(i);scheduleSensitivity();
 }
 if(d.documentField){
  const path=d.documentField;
  if(path==='title'||path==='intro'){state.previewFields??={};state.previewFields[path]=true;}
  setPath(path,el.innerText);
  const input=[...app.querySelectorAll('[data-path]')].find(input=>input.dataset.path.replaceAll(':','.')===path);
  if(input)input.value=el.innerText;
 }
 if(d.edit){
  state.edits[d.edit]=el.innerText;
  const cell=el.closest('[data-merge-keys]');
  if(cell)for(const key of JSON.parse(cell.dataset.mergeKeys))state.edits[key]=el.innerText;
 }
 if(step===1&&(d.path||d.name)){
  document.querySelectorAll('.stepper button').forEach((b,n)=>b.disabled=n+1>reached);
  refreshItemRiskBadges();
 }
 if(step===1&&basicsChecked&&(d.path||d.name))showBasicsIssues();
 if(step===4&&d.path)refreshPreview();
});
document.addEventListener('focusout',e=>{
 if(!e.target.dataset.name)return;
 if(e.relatedTarget?.matches('[data-item-suggestion]')&&e.target.closest('.item-row').contains(e.relatedTarget))return;
 commitItemName(e.target);
 refreshItemRiskBadges();
 if(basicsChecked)showBasicsIssues();
});
document.addEventListener('change',e=>{
 const {dataset:d,checked,value}=e.target;
 if(d.itemPreset){
  const item=getItem(d.itemPreset);
  const manual=value==='custom';
  if(manual)item.manualName=true;
  else {
   delete item.manualName;
   if(item.name!==value){
    item.name=value;delete item.kind;invalidateItems([item]);
   }
  }
  render();
  app.querySelector(manual?`[data-name="${item.id}"]`:`[data-item-menu="${item.id}"]`).focus({preventScroll:true});
 }
 if('child' in d){state.child=value==='yes';refreshPreview();}
 if(d.enable){
  const g=state.groups[d.enable];
  g.enabled=checked;
  if(checked&&!g.items.length)add(d.enable);
  invalidateItems(g.items);
  reached=1;render();
  document.querySelector(`[data-enable="${d.enable}"]`).focus();
 }
 if('outside' in d){state.groups.provide.outside=checked;invalidateItems(state.groups.provide.items);render();}
 if(d.required){const i=getItem(d.required);changeRequired(i,checked);invalidateItems([i]);render();document.querySelector(`[data-required="${d.required}"]`).focus();}
 if(d.kind){const i=getItem(d.kind);changeClassification(i,value);render();document.querySelector(`[data-kind="${d.kind}"]`)?.focus();}
 if('pickArticle' in d){lawPicker.article=value;lawPicker.paragraph='';lawPicker.clause='';setPickedCitation();}
 if('pickParagraph' in d){lawPicker.paragraph=value;lawPicker.clause='';setPickedCitation();}
 if('pickClause' in d){lawPicker.clause=value;setPickedCitation();}
 if('groundType' in d){freshLawPicker();state.groundDraft=groundInitial(value);editorOpen=true;render();}
 if('lawMode' in d){lawSearch.mode=value;lawSearch.candidates=[];lawSearch.error='';lawSearch.note='';lawSearch.rejected=[];render();}
 if('basisCode' in d)chooseBasis(value);
 if('lawConditions' in d)state.groundDraft.conditionsConfirmed=checked;
 if('lawAuthority' in d)state.groundDraft.authorityConfirmed=checked;

 if('extraBasis' in d){const draft=state.groundDraft;const codes=additionalCodes(draft).filter(code=>code!=='residentLaw'&&code!==d.extraBasis);draft.additionalBasisCodes=checked?[...codes,d.extraBasis]:codes;clearAiReview(draft);render();}
 if('scopeAll' in d){const draft=state.groundDraft;draft.specific=false;draft.ids=checked?applicableEntries(draft).map(({i})=>i.id):[];draft.additionalBasisCodes=additionalCodes(draft);clearAiReview(draft);draft.conditionsConfirmed=false;draft.authorityConfirmed=false;render();}
 if(d.scope){
  const draft=state.groundDraft;
  draft.ids=checked?[...draft.ids,d.scope]:draft.ids.filter(k=>k!==d.scope);draft.additionalBasisCodes=additionalCodes(draft);
  clearAiReview(draft);
  draft.conditionsConfirmed=false;draft.authorityConfirmed=false;
  if(rnn(getItem(d.scope).name))draft.specific=false;
  render();document.querySelector(`[data-scope="${d.scope}"]`)?.focus();
 }
 if('specific' in d){const draft=state.groundDraft;draft.specific=checked;clearAiReview(draft);render();document.querySelector('[data-specific]')?.focus();}
});
function basicsIssues(){
 const issues=[];
 const add=(selector,text)=>issues.push({selector,text});
 const active=Object.entries(state.groups).filter(([,g])=>g.enabled);
 if(!active.length)add('[data-enable="collect"]','처리 유형을 하나 이상 사용으로 선택해 주세요.');
 for(const [key,g] of active){
  const name=groupNames[key];
  if(key==='provide'&&!g.recipient.trim())add('[data-path="groups.provide.recipient"]','제공받는 자를 입력해 주세요.');
  if(!g.purpose.trim())add(`[data-path="groups.${key}.purpose"]`,'이용 목적을 입력해 주세요.');
  if(!g.period.trim())add(`[data-path="groups.${key}.period"]`,'보유 및 이용 기간을 입력해 주세요.');
  if(!g.items.length)add(`[data-add="${key}"]`,name+'의 개인정보 항목을 하나 이상 추가해 주세요.');
  g.items.forEach((item,index)=>{
   if(!item.name.trim()){
    const field=isManualItemName(item)?'data-name':'data-item-menu';
    add(`[${field}="${item.id}"]`,name+'의 '+(index+1)+'번째 개인정보 항목명을 선택하거나 직접 입력해 주세요.');
   }
  });
 }
 return issues;
}
function showBasicsIssues(){
 const issues=basicsIssues();
 for(const control of app.querySelectorAll('[data-basic-invalid]')){
  document.getElementById(control.getAttribute('aria-describedby'))?.remove();
  control.removeAttribute('data-basic-invalid');
  control.removeAttribute('aria-invalid');
  control.removeAttribute('aria-describedby');
 }
 issues.forEach(({selector,text},index)=>{
  const control=app.querySelector(selector);
  const error=document.createElement('small');
  error.className='basic-error';
  error.id='basic-error-'+index;
  error.textContent=text;
  if(control.matches('[data-name], [data-item-menu]'))control.parentElement.append(error);
  else control.after(error);
  control.setAttribute('data-basic-invalid','');
  if(!control.matches('button')||control.hasAttribute('data-item-menu'))control.setAttribute('aria-invalid','true');
  control.setAttribute('aria-describedby',error.id);
 });
 return issues;
}
function validateBasics(){
 app.querySelectorAll('[data-name]').forEach(input=>commitItemName(input));
 basicsChecked=true;
 const [first]=showBasicsIssues();
 if(!first)return true;
 app.querySelector(first.selector).focus();
 return false;
}
function startBlankConsent(){
 clearTimeout(sensitivityTimer);workSession=null;clearWorkSession();clearSavedDraft();state=newDraft();
 lawSearch={busy:false,candidates:[],error:'',note:'',mode:'live',rejected:[],version:lawSearch.version+1};
 freshLawPicker();editorOpen=false;documentEditing=false;a4PreviewCache=null;finalDocument=null;basicsChecked=false;message='';tab='collect';reached=0;

 go(1);
}
function positionItemMenu(menu,trigger){const r=trigger.getBoundingClientRect(),height=window.visualViewport?.height||innerHeight,below=height-r.bottom-8,above=r.top-8,up=below<180&&above>below;menu.style.top=up?'auto':'calc(100% + 4px)';menu.style.bottom=up?'calc(100% + 4px)':'auto';menu.style.maxHeight=Math.min(180,Math.max(40,up?above:below))+'px';}
function closeItemMenus(){document.querySelectorAll('.item-options').forEach(menu=>menu.hidden=true);document.querySelectorAll('[data-item-menu]').forEach(button=>button.setAttribute('aria-expanded','false'));}
let itemDrag=null,touchDrag=null;
function dragTarget(target){return target?.closest('[data-drop-group],[data-item-row]');}
function validItemDrop(context,target){if(!target||context?.group!==(target.dataset.dropGroup||target.dataset.itemGroup))return false;const item=getItem(context.id),category=target.closest('[data-drop-category]')?.dataset.dropCategory;return step!==2||!category||Boolean(item&&canChangeClassification(item,category));}
function moveItemDrop(context,target,after=false){
 if(!validItemDrop(context,target))return false;
 const g=state.groups[context.group],item=g.items.find(i=>i.id===context.id);if(!item)return false;
 const category=target.closest('[data-drop-category]')?.dataset.dropCategory;
 if(step===2&&category&&stepClass({i:item})!==category&&!changeClassification(item,category))return false;
 const targetItem=g.items.find(i=>i.id===target.dataset.itemRow);
 if(targetItem&&targetItem!==item){
  if(step===1&&Boolean(item.required)!==Boolean(targetItem.required))return false;
  g.items=g.items.filter(i=>i!==item);g.items.splice(g.items.indexOf(targetItem)+(after?1:0),0,item);
 }
 sortRequired(g);state.edits={};render();document.querySelector(`[data-drag-item="${item.id}"]`)?.focus({preventScroll:true});return true;
}
document.addEventListener('dragstart',e=>{const handle=e.target.closest('[data-drag-item]');if(!handle)return;itemDrag={id:handle.dataset.dragItem,group:handle.dataset.dragGroup};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',itemDrag.id);});
document.addEventListener('dragover',e=>{const target=dragTarget(e.target);document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'));if(validItemDrop(itemDrag,target)){e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('drag-over');}});
document.addEventListener('drop',e=>{const target=dragTarget(e.target);if(validItemDrop(itemDrag,target)){e.preventDefault();const r=target.getBoundingClientRect();moveItemDrop(itemDrag,target,e.clientY>r.top+r.height/2);}itemDrag=null;document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'));});
document.addEventListener('dragend',()=>{itemDrag=null;document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'));});
document.addEventListener('pointerdown',e=>{const handle=e.target.closest('[data-drag-item]');if(!handle||e.pointerType==='mouse')return;e.preventDefault();handle.setPointerCapture(e.pointerId);touchDrag={id:handle.dataset.dragItem,group:handle.dataset.dragGroup};});
document.addEventListener('pointermove',e=>{if(!touchDrag)return;const target=dragTarget(document.elementFromPoint(e.clientX,e.clientY));document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'));if(validItemDrop(touchDrag,target))target.classList.add('drag-over');});
document.addEventListener('pointerup',e=>{if(!touchDrag)return;const target=dragTarget(document.elementFromPoint(e.clientX,e.clientY));if(target){const r=target.getBoundingClientRect();moveItemDrop(touchDrag,target,e.clientY>r.top+r.height/2);}touchDrag=null;document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'));});
document.addEventListener('pointercancel',()=>{touchDrag=null;document.querySelectorAll('.drag-over').forEach(n=>n.classList.remove('drag-over'));});
document.addEventListener('keydown',e=>{
 const grip=e.target.closest('[data-drag-item]');
 if(grip&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();const group=grip.dataset.dragGroup,g=state.groups[group],item=getItem(grip.dataset.dragItem);
  if(step===2&&['ArrowLeft','ArrowRight'].includes(e.key)){const allowed=stepClasses(group).filter(c=>canChangeClassification(item,c));const next=allowed[(allowed.indexOf(stepClass({i:item}))+(e.key==='ArrowRight'?1:allowed.length-1))%allowed.length];changeClassification(item,next);render();document.querySelector(`[data-drag-item="${item.id}"]`)?.focus();}
  else if(['ArrowUp','ArrowDown'].includes(e.key)){const peers=g.items.filter(i=>step===2?stepClass({i})===stepClass({i:item}):Boolean(i.required)===Boolean(item.required));const index=peers.indexOf(item)+(e.key==='ArrowDown'?1:-1),target=peers[index];if(target)moveItemDrop({id:item.id,group},document.querySelector(`[data-item-row="${target.id}"]`),e.key==='ArrowDown');}
 }
 const picker=e.target.closest('.item-picker');if(!picker)return;const menu=picker.querySelector('.item-options'),trigger=picker.querySelector('[data-item-menu]');
 if(e.key==='Escape'){closeItemMenus();trigger.focus();e.preventDefault();}
 if(e.key==='Tab')closeItemMenus();
 if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
  e.preventDefault();menu.hidden=false;trigger.setAttribute('aria-expanded','true');positionItemMenu(menu,trigger);const options=[...menu.querySelectorAll('[role=option]')];let n=options.indexOf(document.activeElement);n=e.key==='Home'?0:e.key==='End'?options.length-1:(n+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options[n]?.focus();
 }
});

document.addEventListener('click',e=>{
 const summary=e.target.closest('.manual-ground>summary,.candidate-block>summary');
 if(summary){if(summary.parentElement.matches('.manual-ground'))editorOpen=!summary.parentElement.open;else{lawSearch.candidateOpen??={};lawSearch.candidateOpen[Number(summary.parentElement.dataset.candidate)]=!summary.parentElement.open;}}
 const group=e.target.closest('.law-options-group>summary');if(group){const type=group.parentElement.dataset.lawGroup;lawSearch.groupOpen??={};lawSearch.groupOpen[type]=!group.parentElement.open;if(!group.parentElement.open){e.preventDefault();lawSearch.showAlternatives??={};lawSearch.showAlternatives[type]=true;lawSearch.hidden=(lawSearch.hidden||[]).filter(n=>lawSearch.candidates[n]?.type!==type);render();} }
 if(!e.target.closest('.item-picker'))closeItemMenus();
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.previewZoom){const frame=document.querySelector('.a4-document-frame');frame.dataset.zoom=d.previewZoom==='fit'?1:Math.max(.5,Math.min(2,Math.round(((Number(frame.dataset.zoom)||1)+Number(d.previewZoom))*10)/10));fitA4Page();return;}
 if('newConsent' in d){openQuickCreate();return;}
 if('resumeDraft' in d){resumeDraft();return;}
 if(d.previewMove){showA4Page(Number(document.querySelector('.a4-document-frame')?.dataset.currentPage||1)+Number(d.previewMove));return;}
 if(d.itemMenu){const menu=document.getElementById('item-options-'+d.itemMenu),open=menu.hidden;closeItemMenus();menu.hidden=!open;b.setAttribute('aria-expanded',String(open));if(open)positionItemMenu(menu,b);}
 if(d.selectItem){const select=document.querySelector(`[data-item-preset="${d.selectItem}"]`);select.value=d.value;select.dispatchEvent(new Event('change',{bubbles:true}));}

 if('retryClassification' in d)checkSensitivity(true);
 if('guide' in d){openGuide();return;}
 if('start' in d){if(b.id==='workNav'){resumeDraft();return;}if((hasDraftChanges()||workSession)&&!confirm('현재 작성 중인 내용을 삭제하고 처음부터 새 동의서를 만드시겠습니까? 기존 챗봇 대화와 이 탭에 24시간 보관되는 작성본·최종본도 삭제됩니다.'))return;startBlankConsent();return;}
 if(d.itemSuggestion){
  const input=b.closest('.item-row').querySelector('[data-name]');
  commitItemName(input,d.itemSuggestion).focus({preventScroll:true});
  refreshItemRiskBadges();
  if(basicsChecked)showBasicsIssues();
 }
 if('quickCreate' in d||'navQuick' in d)openQuickCreate();
 if(d.quickMethod)showQuickMethod(d.quickMethod);
 if('go' in d)go(Number(d.go));
 if(d.add){
  const i=add(d.add);render();app.querySelector(`[data-item-menu="${i.id}"]`).focus();
 }
 if(d.bulkRequired&&canSetRequired(d.bulkRequired)){
  const required=b.value==='required';
  const changed=state.groups[d.bulkRequired].items.filter(i=>i.required!==(rnn(i.name)?true:required));
  changed.forEach(i=>i.required=rnn(i.name)?true:required);sortRequired(state.groups[d.bulkRequired]);
  if(changed.length){
   invalidateItems(changed);
   render();
   app.querySelector(`[data-bulk-required="${d.bulkRequired}"][value="${b.value}"]`).focus({preventScroll:true});
  }
 }
 if(d.delete){const item=getItem(d.delete);for(const g of Object.values(state.groups))g.items=g.items.filter(i=>i.id!==d.delete);invalidateItems([item]);render();}
 if('next' in d){
  if(step===2&&!entries().length){feedback('검토할 항목을 하나 이상 입력해 주세요.');return;}
  go(step+1);
 }
 if('catalogSearch' in d)searchCatalog();
 if('catalogRetry' in d)searchCatalog(1,Boolean(lawPicker.cursor));
 if('aiReview' in d)reviewGround();
 if('catalogLaw' in d)selectCatalogLaw(Number(d.catalogLaw));
 if('aiLaw' in d)findLaws();
 if('verifyLaw' in d)verifyGround();
 if('dismissLaw' in d){
  const n=Number(d.dismissLaw),key=candidateKey(lawSearch.candidates[n],n);
  state.grounds=state.grounds.filter(b=>b.candidateKey!==key);syncGrounds();state.edits={};
  lawSearch.dismissed??=[];if(!lawSearch.dismissed.includes(n))lawSearch.dismissed.push(n);lawSearch.hidden??=[];if(!lawSearch.hidden.includes(n))lawSearch.hidden.push(n);
  lawSearch.candidateOpen??={};lawSearch.candidateOpen[n]=false;
  if(state.groundDraft?.candidateKey===key){lawSearch.drafts??={};lawSearch.drafts[key]=structuredClone(state.groundDraft);state.groundDraft=null;}
  render();
 }
 if('showLaws' in d){lawSearch.showAlternatives??={};lawSearch.showAlternatives[d.showLaws]=true;render();}
 if('useLaw' in d){
  if(state.groundDraft?.candidateKey){lawSearch.drafts??={};lawSearch.drafts[state.groundDraft.candidateKey]=structuredClone(state.groundDraft);}
  const n=Number(d.useLaw),candidate=lawSearch.candidates[n],key=candidate?candidateKey(candidate,n):'';
  const applied=state.grounds.find(b=>b.candidateKey===key),pending=lawSearch.drafts?.[key];
  if(candidate){lawSearch.showAlternatives??={};lawSearch.showAlternatives[candidate.type]=false;freshLawPicker();lawSearch.candidateOpen??={};lawSearch.candidateOpen[n]=true;
   state.groundDraft=applied?{...applied,ids:[...applied.ids],editId:applied.id}:pending?structuredClone(pending):keepSignedProof({...groundInitial(candidate.type),...candidate,ids:[],specific:false,conditionsConfirmed:false,authorityConfirmed:false,candidateKey:key},candidate);
   message='적용할 항목과 법령의 요건을 확인한 후 적용하세요.';render();document.querySelector('.candidate-editor')?.scrollIntoView({behavior:'smooth'});
  }
 }
 if('search' in d){state.search=!state.search;render();document.querySelector('[data-search]').focus();}
 if('addGround' in d){
  if(state.groundDraft?.candidateKey){lawSearch.drafts??={};lawSearch.drafts[state.groundDraft.candidateKey]=structuredClone(state.groundDraft);}
  const first=Object.keys(groundTypes).find(k=>k!=='optional'&&groundEntries(k).length);if(!first){feedback('선택 항목은 동의서로 작성합니다. 법령 근거를 추가할 개인정보 유형이 없습니다.');return;}
  freshLawPicker();editorOpen=true;state.groundDraft=groundInitial(first);message='';render();document.querySelector('[data-ground-type]').focus();
 }
 if(d.editGround){freshLawPicker();editorOpen=true;const saved=state.grounds.find(b=>b.id===d.editGround);state.groundDraft={...saved,ids:[...saved.ids],editId:saved.id,candidateKey:null};message='';render();document.querySelector('[data-ground-type]').focus();}
 if('cancelGround' in d){state.groundDraft=null;message='';render();document.querySelector('[data-add-ground]').focus();}
 if('adoptGround' in d)applyGround();
 if(d.removeGround){const removed=state.grounds.find(b=>b.id===d.removeGround);state.grounds=groundsAfterRemoval(state.grounds,d.removeGround);if(state.groundDraft?.editId===d.removeGround)state.groundDraft=null;syncGrounds();state.edits={};message='채택을 취소했습니다.';render();}
 if('toggleDocumentEdit' in d){documentEditing=!documentEditing;render();}
 if('finish' in d&&step===4&&validateDraft()){
  finalDocument=reviewDocument();
  go(5);
 }
 if(('pdf' in d||'print' in d||'hwpx' in d)&&(step!==5||!finalDocument))return;
 if('pagePreview' in d)previewPages(b);
 if('print' in d){document.querySelector('#print').innerHTML=exportMarkup();window.print();}
 if('pdf' in d||'hwpx' in d)downloadDocument(b,'pdf' in d?'pdf':'hwpx');
});
function watchLocalPreview(){
 if(location.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
 const selectionKey='consent-preview-template';
 const picker=quickForm.elements.template;
 try{
  const previousTitle=sessionStorage.getItem(selectionKey);
  sessionStorage.removeItem(selectionKey);
  if(previousTitle!==null){
   showQuickMethod('template',false);
   picker.value=Array.from(picker.options).find(option=>option.textContent===previousTitle)?.value||'';
   updateQuickPreview();
   quickDialog.showModal();
  }
 }catch{
  // The preview can still update when session storage is unavailable.
 }

 const version=doc=>{
  const script=doc.querySelector('script[src^="app.js"]')?.getAttribute('src');
  const style=doc.querySelector('link[href^="style.css"]')?.getAttribute('href');
  return script&&style?`${script}|${style}`:null;
 };
 const loadedVersion=version(document);
 const canReload=()=>!document.hidden&&step===0&&!hasDraftChanges()&&((quickDialog.open&&!quickForm.hidden)||!document.querySelector('dialog[open]'));
 let checking=false;
 setInterval(async ()=>{
  if(checking||!canReload())return;
  checking=true;
  try{
   const response=await fetch(location.pathname,{cache:'no-store'});
   if(!response.ok)return;
   const latest=version(new DOMParser().parseFromString(await response.text(),'text/html'));
   if(!latest||latest===loadedVersion||!canReload())return;
   if(quickDialog.open){
    try{sessionStorage.setItem(selectionKey,picker.selectedOptions[0]?.textContent||'');}catch{}
   }
   location.reload();
  }catch{
   // The local server may be restarting. Check again on the next interval.
  }finally{
   checking=false;
  }
 },2000);
}
restoreWorkSession();
if(restoreDraft()&&step===0)step=lastDraftStep;
if(location.hash.startsWith('#guide'))step=-2;
render();
if(step===-2&&location.hash.length>7)document.getElementById(location.hash.slice(1))?.scrollIntoView();
resumeWork();
watchLocalPreview();

function zipStored(files){
 const enc=new TextEncoder(), chunks=[], directory=[];
 let offset=0, directorySize=0;
 for(const [name,content] of Object.entries(files)){
  const key=enc.encode(name), bytes=typeof content==='string'?enc.encode(content):Uint8Array.from(atob(content.base64),ch=>ch.charCodeAt(0));
  let crc=0xffffffff;
  for(const byte of bytes){
   crc^=byte;
   for(let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  crc^=0xffffffff;
  const local=new DataView(new ArrayBuffer(30)), central=new DataView(new ArrayBuffer(46));
  const u16=(view,pos,value)=>view.setUint16(pos,value,true);
  const u32=(view,pos,value)=>view.setUint32(pos,value,true);
  u32(local,0,0x04034b50);u16(local,4,20);u16(local,12,33);u32(local,14,crc);u32(local,18,bytes.length);u32(local,22,bytes.length);u16(local,26,key.length);
  u32(central,0,0x02014b50);u16(central,4,20);u16(central,6,20);u16(central,14,33);u32(central,16,crc);u32(central,20,bytes.length);u32(central,24,bytes.length);u16(central,28,key.length);u32(central,42,offset);
  chunks.push(local.buffer,key,bytes);
  directory.push(central.buffer,key);
  offset+=30+key.length+bytes.length;
  directorySize+=46+key.length;
 }
 const end=new DataView(new ArrayBuffer(22)), count=Object.keys(files).length;
 end.setUint32(0,0x06054b50,true);end.setUint16(8,count,true);end.setUint16(10,count,true);end.setUint32(12,directorySize,true);end.setUint32(16,offset,true);
 return new Blob([...chunks,...directory,end.buffer],{type:'application/hwp+zip'});
}
const exportMarkup = () => step===5?finalDocument.html:documentHTML();

function exportBody(){
 const body=document.createElement('div');
 body.innerHTML=exportMarkup();
 return body;
}

async function previewPages(button){
 const dialog=document.querySelector('#page-preview');
 const frame=dialog.querySelector('iframe');
 const status=dialog.querySelector('[role="status"]');
 button.disabled=true;
 status.textContent='쪽 미리보기를 만드는 중입니다.';
 frame.hidden=true;
 dialog.showModal();
 try{
  const blob=await (await import('./pdf-export.js')).createPdf(exportBody(),documentTableGrid);
  if(!dialog.open)return;
  const url=URL.createObjectURL(blob);
  frame.src=url;
  frame.hidden=false;
  status.textContent='';
  dialog.addEventListener('close',()=>{
   frame.removeAttribute('src');
   URL.revokeObjectURL(url);
  },{once:true});
 }catch(error){
  console.error('Page preview failed',error);
  status.textContent='쪽 미리보기를 열지 못했습니다. 다시 시도해 주세요.';
 }finally{
  button.disabled=false;
 }
}

async function downloadDocument(button,format){
 const body=exportBody();
 const label=format==='pdf'?'PDF':'한글';
 button.disabled=true;
 feedback(label+' 파일을 만드는 중입니다.');
 try{
  const blob=format==='pdf'?await (await import('./pdf-export.js')).createPdf(body,documentTableGrid):await createHwpx(body);
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=(state.title.trim()||suggestedTitle()).replace(/[\x00-\x1f<>:"/\\|?*]/g,'_').replace(/[. ]+$/,'').slice(0,120)+'.'+format;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  feedback(label+' 파일을 저장했습니다.');
 }catch(error){
  console.error(label+' export failed',error);
  feedback(label+' 파일을 생성하지 못했습니다. 다시 시도해 주세요.');
 }finally{
  button.disabled=false;
 }
}

function documentTableGrid(table){
 const grid=[];
 for(const [rowIndex,row] of Array.from(table.rows).entries()){
  const current=grid[rowIndex]??=[];
  let column=0;
  for(const cell of row.cells){
   while(current[column])column++;
   const span=cell.rowSpan||1;
   const entry={cell,column,start:rowIndex,span};
   for(let offset=0;offset<span;offset++){
    const line=grid[rowIndex+offset]??=[];
    line[column]=entry;
   }
   column++;
  }
 }
 return grid;
}

// Values below use HWPUNIT (1/100 pt). The width matches the A4 template's text area.
function hwpxColumnWidths(table){
 const rows=[...table.rows],width=48189;
 const split=rows[0].cells[0]?.textContent.trim()==='구분';
 const weights=[...rows[0].cells].map(cell=>{const text=cell.textContent.trim();return split?(text==='구분'?.32:text==='개인정보 항목'?1.25:text.includes('이용 목적')?1.23:1):text==='처리 방식'?.32:1;});
 const total=weights.reduce((sum,weight)=>sum+weight,0);
 const widths=weights.map(weight=>Math.floor(width*weight/total));
 widths[widths.length-1]+=width-widths.reduce((sum,part)=>sum+part,0);
 return widths;
}
function hwpxTable(table,paragraph,nextId,preview,cellRenderer){
 const rows=[...table.rows],width=48189,rowHeight=2500,widths=hwpxColumnWidths(table);
 const id=nextId();
 const cells=documentTableGrid(table).map((row,rowIndex)=>{
  const header=rowIndex===0;
  preview.push(row.map(({cell})=>cell.textContent.trim()).join(' | '));
  return `<hp:tr>${row.filter(entry=>entry.start===rowIndex).map(({cell,column,span})=>{
   const emphasis=!header&&(cell.tagName==='TH'||cell.querySelector('strong'));
   const content=cellRenderer?cellRenderer(cell,header):cell.textContent.trim().split(/\r?\n/).map(line=>paragraph(line,20,header?9:emphasis?7:0)).join('');
   return `<hp:tc name="" header="${Number(header)}" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="${header||cell.tagName==='TH'?4:3}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${content}</hp:subList><hp:cellAddr colAddr="${column}" rowAddr="${rowIndex}"/><hp:cellSpan colSpan="1" rowSpan="${span}"/><hp:cellSz width="${widths[column]}" height="${rowHeight*span}"/><hp:cellMargin left="510" right="510" top="420" bottom="420"/></hp:tc>`;
  }).join('')}</hp:tr>`;
 }).join('');
 return `<hp:p id="${nextId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${widths.length}" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="${width}" widthRelTo="ABSOLUTE" height="${rowHeight*rows.length}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="420" bottom="420"/>${cells}</hp:tbl></hp:run></hp:p>`;
}

async function createHwpx(body){
 const response=await fetch('hwpx-template.json');
 if(!response.ok)throw new Error('HWPX template unavailable');
 const files=await response.json();
 const documents=[...body.querySelectorAll('.doc')];
 let id=0;
 const nextId=()=>++id;
 const preview=[];
 const xmlText=text=>safe(text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,''));
 const run=(text,style)=>`<hp:run charPrIDRef="${style}"><hp:t>${xmlText(text)}</hp:t></hp:run>`;
 const richParagraph=(runs,align)=>`<hp:p id="${nextId()}" paraPrIDRef="${align}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${runs}</hp:p>`;
 const paragraph=(text,align,style)=>richParagraph(run(text,style),align);
 let header=files['Contents/header.xml'];
 header=header.replace(/breakNonLatinWord="BREAK_WORD"/g,'breakNonLatinWord="KEEP_WORD"');
 header=header.replace(/textColor="#(?:2E74B5|174DA1)"/g,'textColor="#2154C7"');
 header=header.replace(/<(hh:(?:left|right|top|bottom)Border) type="SOLID"[^>]*\/>/g,'<$1 type="SOLID" width="0.12 mm" color="#000000"/>');
 const paraIds=[...header.matchAll(/<hh:paraPr id="(\d+)"/g)].map(m=>Number(m[1]));
 const tableCenter=Math.max(...paraIds)+1,tableLeft=tableCenter+1,tableRight=tableCenter+2;
 const tableParagraphs=[[20,tableCenter],[21,tableLeft],[23,tableRight]].map(([base,id])=>header.match(new RegExp('<hh:paraPr id="'+base+'"[\\s\\S]*?<\\/hh:paraPr>'))[0].replace('id="'+base+'"','id="'+id+'"').replace(/<hh:lineSpacing[^>]*\/>/g,'<hh:lineSpacing type="PERCENT" value="130" unit="HWPUNIT"/>').replace(/<(hc:(?:intent|left)) value="-?\d+"/g,'<$1 value="0"')).join('');
 // Consent sections stay on one page like the preview: their paragraphs keep with the next one,
 // and the marketing contact line is indented as in the preview.
 const keepBody=tableCenter+3,keepNote=tableCenter+4,marketingLine=tableCenter+5;
 const shape=(base,id,edit)=>edit(header.match(new RegExp('<hh:paraPr id="'+base+'"[\\s\\S]*?<\\/hh:paraPr>'))[0].replace('id="'+base+'"','id="'+id+'"'));
 const keep=xml=>xml.replace('keepWithNext="0"','keepWithNext="1"');
 header=header.replace(/(<hh:paraPr id="21"[\s\S]*?<\/hh:paraPr>)/,xml=>xml.replace(/<hc:intent value="-1250"/g,'<hc:intent value="-1151"').replace(/<hc:left value="1250"/g,'<hc:left value="0"'));
 const extraParagraphs=shape(0,keepBody,keep)+shape(21,keepNote,keep)+shape(0,marketingLine,xml=>keep(xml).replace(/<hc:left value="0"/g,'<hc:left value="1100"'));
 header=header.replace(/(<hh:paraProperties itemCnt=")(\d+)(")/,(_,a,n,b)=>a+(Number(n)+6)+b).replace('</hh:paraProperties>',tableParagraphs+extraParagraphs+'</hh:paraProperties>');
 const charIds=[...header.matchAll(/<hh:charPr id="(\d+)"/g)].map(m=>Number(m[1]));
 const agencyStyle=Math.max(...charIds)+1,whiteUnderlineStyle=agencyStyle+1,marketingStyle=agencyStyle+2;
 const agencyBase=header.match(/<hh:charPr id="7"[\s\S]*?<\/hh:charPr>/)[0],underlineBase=header.match(/<hh:charPr id="8"[\s\S]*?<\/hh:charPr>/)[0];
 const agency=agencyBase.replace('id="7"',`id="${agencyStyle}"`).replace(/height="\d+"/,'height="1500"').replace(/textColor="[^"]+"/,'textColor="#000000"');
 const underline=underlineBase.replace('id="8"',`id="${whiteUnderlineStyle}"`).replace(/textColor="[^"]+"/,'textColor="#FFFFFF"');
 const marketing=agencyBase.replace('id="7"',`id="${marketingStyle}"`).replace(/height="\d+"/,'height="1000"');
 files['Contents/header.xml']=header.replace(/(<hh:charProperties itemCnt=")(\d+)(")/,(_,a,n,b)=>a+(Number(n)+3)+b).replace('</hh:charProperties>',agency+underline+marketing+'</hh:charProperties>');
 const cellRenderer=(cell,isHeader)=>{
  const lines=[[]];
  function visit(node){
   if(node.nodeType===3){const style=isHeader?9:node.parentElement.closest('.doc-important')?7:cell.tagName==='TH'?9:0;const parts=node.textContent.split(/\r?\n/);parts.forEach((text,n)=>{if(n)lines.push([]);if(text)lines[lines.length-1].push(run(text,style));});}
   else if(node.nodeType===1){if(node.tagName==='BR')lines.push([]);else for(const child of node.childNodes)visit(child);}
  }
  visit(cell);return lines.map(parts=>richParagraph(parts.join('')||run('',0),tableCenter)).join('');
 };
 const choiceTable=(rows,table)=>{
  const answer=hwpxColumnWidths(table).at(-1),widths=[48189-answer,answer],rowHeight=2083; // Add approximately 1 mm to each consent row.
  const cells=rows.map((texts,row)=>'<hp:tr>'+texts.map((text,column)=>`<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="3"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${paragraph(text,column===0?tableLeft:tableCenter,column===0?0:9)}</hp:subList><hp:cellAddr colAddr="${column}" rowAddr="${row}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${widths[column]}" height="${rowHeight}"/><hp:cellMargin left="510" right="510" top="342" bottom="341"/></hp:tc>`).join('')+'</hp:tr>').join('');
  return `<hp:p id="${nextId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:tbl id="${nextId()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${rows.length}" colCnt="2" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="48189" widthRelTo="ABSOLUTE" height="${rowHeight*rows.length}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="342" bottom="341"/>${cells}</hp:tbl></hp:run></hp:p>`;
 };
 const noticeFrame=content=>`<hp:p id="${nextId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:tbl id="${nextId()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="1" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="48189" widthRelTo="ABSOLUTE" height="2500" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="600" right="600" top="400" bottom="400"/><hp:tr><hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="1" borderFillIDRef="3"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${content.join('')}</hp:subList><hp:cellAddr colAddr="0" rowAddr="0"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="48189" height="2500"/><hp:cellMargin left="0" right="0" top="0" bottom="0"/></hp:tc></hp:tr></hp:tbl></hp:run></hp:p>`;
 const paragraphs=documents.flatMap(doc=>{let previous=null;const noticeContent=[];return [...doc.querySelectorAll('h1,h3,table,p')].flatMap(node=>{
   const gap=(node.matches('h3,.guardian-heading,.sign > p:first-child,.doc-agency')&&previous&&!previous.matches('.doc-intro'))?[paragraph('',0,0),...(node.matches('.doc-agency,.signature-date')?[paragraph('',0,0)]:[])]:[];previous=node;
   const section=node.closest('.doc-category'),lastChoice=section&&section.querySelector('.doc-choice')===node;
   const keepTogether=xml=>section&&!lastChoice?xml.replace(/^(<hp:p [^>]*?)paraPrIDRef="0"/,'$1paraPrIDRef="'+keepBody+'"').replace(/^(<hp:p [^>]*?)paraPrIDRef="21"/,'$1paraPrIDRef="'+keepNote+'"'):xml;
   const finish=content=>{const result=[...(node.matches('.doc-notice-heading')?[]:gap),...(Array.isArray(content)?content:[content]).map(keepTogether),...(node.matches('h1,.doc-intro,.signature-date')?[paragraph('',0,0)]:[])];if(node.closest('.notice-section')){noticeContent.push(...result);return [];}if(noticeContent.length){const frame=noticeFrame(noticeContent);noticeContent.length=0;return [frame,...result];}return result;};
   if(node.matches('table'))return finish(hwpxTable(node,paragraph,nextId,preview,cellRenderer));
   if(node.matches('.doc-choice')){
    if(node.previousElementSibling?.matches('.doc-choice'))return [];
    const rows=[...node.parentElement.querySelectorAll('.doc-choice')].map(choice=>[...choice.children].map(child=>child.textContent));
    for(const [question,choices] of rows)preview.push(question+' '+choices);
    return finish(choiceTable(rows,section.querySelector('.doc-table')));
   }
   const line=node.querySelector('.signature-line');
   if(line){
    const [before,after]=node.textContent.split(line.textContent);
    preview.push(before+after);
    return finish(richParagraph(run(before,0)+run('　'.repeat(node.matches('.guardian-relationship')?6:9)+'.',whiteUnderlineStyle)+run(after,0),23));
   }
   const title=node.matches('h1');
   const note=node.matches('.doc-note');
   const text=node.matches('.doc-choice')?[...node.children].map(child=>child.textContent).join('   '):node.textContent;
   const align=title||node.matches('.doc-agency')?20:note?21:node.closest('.sign')?23:node.matches('.doc-marketing')?marketingLine:0;
   const style=title?5:node.matches('.doc-agency')?agencyStyle:node.matches('.doc-marketing')?marketingStyle:node.matches('.guardian-heading')?9:node.matches('h3')?7:0;
   return finish(text.split(/\r?\n/).map(line=>{preview.push(line);return paragraph(line,align,style);}));
  });});
 if(!paragraphs.length)throw new Error('No document to export');
 // Attach section controls to the title so the template contributes no blank first line.
 const sectionSetup=files['Contents/section0.xml'].match(/<hp:run[^>]*><hp:secPr[\s\S]*?<\/hp:run>/)[0];
 const firstParagraph=paragraphs.shift().replace(/(<hp:p[^>]*>)/,(_,start)=>start+sectionSetup);
 // Keep page and column settings without the template's empty paragraph.
 files['Contents/section0.xml']=files['Contents/section0.xml']
  .replace(/<hp:p\b[\s\S]*?<\/hp:p>/,()=>firstParagraph)
  .replace(/<hp:margin[^>]*\/>/,'<hp:margin header="2835" footer="2835" gutter="0" left="5669" right="5669" top="4252" bottom="4252"/>')
  .replace('</hp:ctrl>','</hp:ctrl><hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar=""/></hp:ctrl>')
  .replace('</hs:sec>',()=>paragraphs.join('')+'</hs:sec>');
 files['Contents/content.hpf']=files['Contents/content.hpf'].replace('CONSENTTITLE',()=>safe(documents[0].querySelector('h1').textContent));
 files['Preview/PrvText.txt']=preview.join('\r\n');
 return zipStored(files);
}

document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-law-query]')){e.preventDefault();searchCatalog();}});

document.addEventListener('toggle',e=>{if(e.target.matches('.manual-ground')){editorOpen=e.target.open;e.target.querySelector('summary').textContent='법령·처리 근거 추가';}if(e.target.matches('.candidate-block')){lawSearch.candidateOpen??={};lawSearch.candidateOpen[Number(e.target.dataset.candidate)]=e.target.open;}},true);
document.addEventListener('scroll',e=>{const box=e.target;if(box.matches?.('.catalog-results')&&box.scrollTop>0&&box.scrollTop+box.clientHeight>=box.scrollHeight-24&&lawPicker.hasNext&&!lawPicker.loading&&!lawPicker.failed)searchCatalog(1,true);},true);

document.addEventListener('wheel',e=>{const box=e.target.closest?.('.catalog-results');if(box&&e.deltaY>0&&box.scrollTop+box.clientHeight>=box.scrollHeight-24&&lawPicker.hasNext&&!lawPicker.loading&&!lawPicker.failed)searchCatalog(1,true);},{passive:true});
