/* Same-tab recovery only. No server database or transcript analytics. */
let workSession=null;
const workStorageKey='dongui-work-session-v1',workStorageTtl=86400000;
let workSaveTimer;
function saveWorkSession(touch=true){if(!workSession)return;if(touch)workSession.lastActivity=Date.now();try{sessionStorage.setItem(workStorageKey,JSON.stringify({expires:(workSession.lastActivity||Date.now())+workStorageTtl,session:{...workSession,log:workSession.log.slice(-80)}}));workSession.storageError=false;}catch{workSession.storageError=true;}}
function clearWorkSession(){clearTimeout(workSaveTimer);try{sessionStorage.removeItem(workStorageKey);}catch{}}
function restoreWorkSession(){try{const saved=JSON.parse(sessionStorage.getItem(workStorageKey)||'null');if(!saved)return;if(!Number.isFinite(saved.expires)||saved.expires<=Date.now()){clearWorkSession();return;}const s=saved.session;if(!s||!['collect','extra','provide'].includes(s.key)||!Array.isArray(s.log)||s.log.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string')||!s.groups||!Array.isArray(s.messages))throw Error();if(s.plan&&!Array.isArray(s.plan.items))throw Error();s.log=s.log.filter((m,i)=>i!==0||m.role!=='assistant'||!m.content.startsWith('먼저 수집·이용 업무를 확인하겠습니다.'));
const interrupted=s.busy;s.busy=false;s.needsRefresh=true;s.error=interrupted?'이전 조회가 완료되지 않았습니다. 저장된 내용을 유지했으니 다시 확인해 주세요.':'';for(const group of Object.values(s.groups))group.checkedAt=0;workSession=s;step=-1;}catch{clearWorkSession();}}
function workStale(plan){return !plan?.checkedAt||Date.now()>=(plan.evidenceExpiresAt||plan.checkedAt+workStorageTtl);}
function workNeedsRefresh(s){
 return s.needsRefresh||workStale(s.plan)||Object.keys(s.manual).some(key=>s.manual[key].trim()!==(s.plan?.checkedManual?.[key]||'').trim());
}
function workText(value){return safe(value).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>');}
function workQuestionTitle(text){return /^선택 항목.*(?:보유|기간)/.test(text)?'선택 항목 보유기간':/^선택 항목.*목적/.test(text)?'선택 항목 이용 목적':/주민등록번호|민감정보|처리.*근거/.test(text)?'주민등록번호·민감정보 처리 근거':/보유|보존|기간/.test(text)?'보유 및 이용기간':/기관|제공받/.test(text)?'기관 확인':/항목|개인정보|계좌|은행|예금주/.test(text)?'개인정보 항목':'추가 확인';}
function workPlanItems(p){return [...new Map([...(p?.items||[]),...(p?.retainedItems||[]).map(i=>({...i,pending:true,retained:true}))].map(i=>[i.name,i])).values()];}
function workIncomeOptions(question){
 const income=[...new Set((question.match(/기타\s*소득|사업\s*소득/g)||[]).map(value=>value.replace(/\s/g,'')))];
 if(income.length!==2)return null;
 return income.map(value=>value==='기타소득'?'기타소득 (일회성 용역)':'사업소득 (계속·반복 용역)');
}
function workChoiceOptions(q){const text=String(q||'').trim(),pair=text.match(/O\s*[:：]\s*(.+?)\s*\/\s*X\s*[:：]\s*(.+?)(?:\s+직접 입력|$)/);if(pair)return workIncomeOptions(pair[1]+' '+pair[2])||[pair[1].trim(),pair[2].trim()];const income=workIncomeOptions(text);if(income)return income;const either=text.match(/^(.+?)(?:인가요|입니까|일까요|인지요)[?？]?\s*,?\s*(?:아니면|또는|혹은)\s+(.+?)(?:인가요|입니까|일까요|인지요)[?？]?$/);if(!either)return null;const topic=either[1].match(/^(.*[은는이가])\s+(.+)$/);return [(topic?topic[2]:either[1]).trim(),either[2].trim()];}
// A choice that asks for more ("변경", "직접 입력" …) or a question answered in words gets its own answer box.
function workNeedsDetail(q,kind,choice){if(!choice)return false;if(kind&&kind!=='generic')return choice==='X';const options=workChoiceOptions(q),label=options?(choice==='O'?options[0]:options[1]):'';return /입력|알려|수정|변경|다른|직접|일부/.test(label);}
function workDetailKey(q,kind){return kind?(kind==='generic'?q:kind):'free:'+q;}
function workDetailField(q,kind,selected){const free=!kind&&/[?？]|알려|입력해/.test(q);if(!free&&!workNeedsDetail(q,kind,selected))return '';const key=workDetailKey(q,kind),value=kind?workSession?.choices?.[key]?.detail:workSession?.freeAnswers?.[q];const label=kind==='period'?'변경할 보유 및 이용기간':kind==='items'?'추가·삭제할 개인정보 항목':kind==='optionalPeriod'?'선택 항목 보유 및 이용기간':kind==='optionalPurpose'?'선택 항목 이용 목적':free?'답변':'추가로 알려주실 내용';const hint=kind==='period'||kind==='optionalPeriod'?'예: 동의 철회 시까지':kind==='optionalPurpose'?'예: 행사 소식 안내':kind==='items'?'예: 생년월일 추가, 예금주명 삭제':'';return `<label class="field work-choice-detail"><span>${label}</span><textarea rows="2" maxlength="500" data-work-detail="${safe(key)}" data-work-question="${safe(q)}" placeholder="${safe(hint)}">${safe(value||'')}</textarea></label>`;}
function workBinaryKind(q,title){const p=workSession?.plan;if(title==='선택 항목 보유기간')return 'optionalPeriod';if(title==='선택 항목 이용 목적')return 'optionalPurpose';if(title==='보유 및 이용기간')return p?.period?'period':'';if(title==='개인정보 항목')return workPlanItems(p).length?'items':'';return workChoiceOptions(q)||!/어느|어떤|무엇|누구|얼마|언제|알려|입력/.test(q)&&/인가요|맞나요|있나요|하나요|할까요|나요|한가요/.test(q)?'generic':'';}
const workQuestionText=q=>q.replace(/\s*O\s*[:：].*$/s,'').trim();
function workUniqueQuestions(questions){
 const distinct=[...new Map(questions.map(q=>[workQuestionText(q).replace(/[\s?？.]/g,''),q])).values()];
 const residentUse=q=>/주민(?:등록)?번호/.test(q)&&/처리|수집|사용/.test(q)&&!/담당|의무자|용도|어떤|무엇|보유|기간/.test(q);
 const relevant=distinct.filter(q=>residentUse(workQuestionText(q)));
 const preferred=relevant.find(q=>/불가피|필요/.test(workQuestionText(q)))||relevant[0];
 return distinct.filter(q=>!relevant.includes(q)||q===preferred);
}
function workPlanMessage(plan){
 const compactGround=({cite:label,law,article,paragraph,clause,basisCode})=>({cite:label,law,article,paragraph,clause,basisCode});
 return {period:plan.period||plan.retainedPeriod,periodReason:plan.periodOrigin==='draft'?plan.suggestionReason:'',
  items:workPlanItems(plan).map(i=>({...i})),grounds:(plan.grounds||[]).map(compactGround),proposedGrounds:(plan.proposedGrounds||[]).map(compactGround),
  // Keep the official text so each chat ground can be expanded to its source.
  verifiedSources:(plan.verifiedSources||[]).map(({law,article,cite:label,excerpt,articleExcerpt})=>({law,article,cite:label,excerpt:String(excerpt||'').slice(0,6000),articleExcerpt:String(articleExcerpt||'').slice(0,6000)}))};
}
function workMessage(message,interactive=false){
 const itemNames=message.items?.map(i=>safe(i.name)+(i.pending&&rnn(i.name)?' (적용 요건 확인 필요)':'')).join(', ');
 const period=message.period?`<p class="work-result"><strong>보유 및 이용기간:</strong> ${safe(message.period)}</p>${message.periodReason?`<p class="muted">${safe(message.periodReason)}</p>`:''}`:'';
 const body=message.content.split(/\n+/).filter(Boolean).map(line=>`<p>${workText(line)}</p>`).join('');const groups=new Map();
 const userContext=[workSession?.business,...(workSession?.messages||[]).filter(m=>m.role==='user').map(m=>m.content)].join(' ').replace(/\s/g,'');
 const knownResident=/주민(?:등록)?번호/.test(userContext)&&/강사료|강연료|자문료|원천징수|지급명세서|기타소득|진료/.test(userContext);
 for(const q of workUniqueQuestions(Array.isArray(message.questions)?message.questions:[])){if(/기관명|기관의?\s*(?:이름|명칭)|어느 기관/.test(q)||knownResident&&/민감정보나 주민등록번호|주민등록번호.*(?:업무|용도).*알려/.test(q))continue;const title=workQuestionTitle(q),key=/O\s*[:：].+\/\s*X\s*[:：]/.test(q)&&!['보유 및 이용기간','개인정보 항목'].includes(title)?title+'\u0000'+q:title;if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(q);}
 const questions=[...groups].map(([key,rows])=>{const title=key.split('\u0000')[0];let q=rows.size>1?(title==='보유 및 이용기간'?'보유·이용기간은 초안대로 적용할까요?':title==='개인정보 항목'?'초안의 개인정보 항목을 그대로 사용할까요?':[...rows].sort((a,b)=>b.length-a.length)[0]):[...rows][0];const kind=interactive?workBinaryKind(q,title):'';const saved=workSession?.choices?.[kind==='generic'?q:kind];const selected=kind==='items'&&saved?(saved.keep?'O':'X'):saved?.choice;
 if(kind==='items')q='초안의 개인정보 항목을 그대로 사용할까요?'; // also rewrites older saved sessions whose question had O/X reversed
 if(interactive&&title==='보유 및 이용기간'&&!workSession.plan?.period)q='보유 및 이용기간을 입력해 주세요.';
 if(interactive&&title==='개인정보 항목'&&!workPlanItems(workSession.plan).length)q='수집할 개인정보 항목을 입력해 주세요.';
 const options=['generic','optionalPeriod','optionalPurpose'].includes(kind)?workChoiceOptions(q):null;const labels=kind==='period'?['O · 초안 기간 유지','X · 기간 변경']:kind==='items'?['O · 현재 항목 유지','X · 항목 변경']:options?['O · '+options[0],'X · '+options[1]]:['O · 예, 맞습니다','X · 아니요, 아닙니다'];
 return `<li><strong>${title}</strong><p>${workText(workQuestionText(q))}</p>${kind?`<div class="work-choice-buttons" role="group" aria-label="${safe(title)} O/X 답변">${['O','X'].map((choice,i)=>`<button type="button" data-work-choice="${choice}" data-work-choice-kind="${kind}" data-work-question="${safe(q)}" aria-pressed="${selected===choice}">${safe(labels[i])}</button>`).join('')}</div>`:''}${interactive?workDetailField(q,kind,selected):''}</li>`;}).join('');return `${body}${itemNames?`<p class="work-result"><strong>개인정보 항목:</strong> ${itemNames}</p>${workItemsSummary(message.items)}`:''}${period}${message.role==='assistant'&&(message.items||message.grounds)?workGroundsSummary(message,false,true):''}${questions?`<ol class="work-questions">${questions}</ol>${interactive?'<p class="muted">각 질문에 답한 뒤 아래 \'답변 보내기\'로 한 번에 보내세요.</p>':''}`:''}`;
}
function workGroundsSummary(plan,stale=false,inChat=false){
 const supplementary={residentLaw:'주민등록번호 처리',sensitiveLaw:'민감정보 처리',uniqueLaw:'고유식별정보 처리'};
 const entered=[...(plan.grounds||[]).map(g=>({...g,pending:false})),...(plan.proposedGrounds||[]).map(g=>({...g,pending:true}))];
 const rows=new Map();for(const g of entered){const key=g.cite||cite(g);const row=rows.get(key)||{cite:key,role:supplementary[g.basisCode]||'수집·이용',pending:true};row.pending=row.pending&&g.pending;rows.set(key,row);}
 const items=[...new Map([...(plan.items||[]),...(plan.retainedItems||[])].map(i=>[i.name,i])).values()];
 const covered=new Set(entered.flatMap(g=>g.itemNames||[]));const missing=items.filter(i=>!covered.has(i.name));
 const entries=workLawEntries(plan,rows,inChat);
 return `<div class="${inChat?'work-result-laws':'work-law-plan'}"><h4>법적 근거</h4>${entries?(inChat?`<ul>${entries}</ul>`:`<div class="work-law-originals">${entries}</div>`):'<p class="notice">현재 조회 결과에서 적용할 근거를 찾지 못했습니다.</p>'}${!inChat&&missing.length?`<details class="work-missing-grounds"><summary>근거 확인이 필요한 항목 ${missing.length}개</summary><p>${missing.map(i=>safe(i.name)).join(', ')}</p></details>`:''}</div>`;
}
function workLawEntries(plan,rows,inChat=false){
 const originals=new Map();
 for(const g of [...(plan.grounds||[]),...(plan.proposedGrounds||[]),...(plan.verifiedSources||[])]){
  const label=g.cite||cite(g);
  const clause=g.clause||/조.*제\s*\d+(?:의\d+)?\s*호/.test(label);
  const paragraph=g.paragraph||/조.*제\s*\d+(?:의\d+)?\s*항/.test(label);
  const scoped=clause||paragraph;
  const excerpt=clause?g.excerpt:paragraph?(g.paragraphExcerpt||g.excerpt):(g.articleExcerpt||g.excerpt);
  const body=excerpt;
  const current=originals.get(label);
  if(!current||body&&!current.body||!scoped&&g.articleExcerpt)originals.set(label,{...g,body});
 }
 return [...rows].map(([label,row])=>{
  const g=originals.get(label);
  const name=`<strong>${safe(label)}</strong> <span class="muted">· ${safe(row.role)}</span>`;
  if(!g)return inChat?`<li><p>${name}</p></li>`:`<p>${name}</p>`;
  const article=String(g.article||'').replace(/^([0-9]+)(?:의([0-9]+))?$/,(_,number,sub)=>`제${number}조${sub?'의'+sub:''}`);
  const url=g.law?'https://www.law.go.kr/법령/'+encodeURIComponent(g.law)+(article?'/'+encodeURIComponent(article):''):'';
  const entry=`<details><summary>${name}</summary>${g.body?`<blockquote class="law-excerpt">${safe(g.body)}</blockquote>`: ''}${url?`<a href="${safe(url)}" target="_blank" rel="noopener">국가법령정보센터에서 보기 ↗</a>`:''}</details>`;
  return inChat?`<li>${entry}</li>`:entry;
 }).join('');
}
function workSummaryFields(purpose,items,period,optional={}){const names=(items||[]).map(i=>safe(i.name)+(i.retained?' (이전 항목 · 재확인 필요)':i.pending?' (확인 필요)':''));return `<dl class="work-fields"><dt>목적</dt><dd>${safe(purpose)||'확인 필요'}</dd><dt>개인정보 항목</dt><dd>${names.join(', ')||'확인 필요'}</dd><dt>보유기간</dt><dd>${safe(period)||'확인 필요'}</dd>${optional.purpose?`<dt>선택 항목 이용 목적</dt><dd>${safe(optional.purpose)}</dd>`:''}${optional.period?`<dt>선택 항목 보유기간</dt><dd>${safe(optional.period)}</dd>`:''}</dl>`;}

function workItemsSummary(items){return `<details class="work-item-details"><summary>항목별 분류와 확인 상태</summary><ul>${items.map(i=>`<li>${safe(i.name)}: <span class="muted">${rnn(i.name)||i.classification==='unique'?'고유식별정보':i.classification==='sensitive'?'민감정보':'일반 개인정보'}${i.pending?(rnn(i.name)?' · 적용 요건 추가 확인':' · 이전 항목 · 재확인 필요'):''}</span></li>`).join('')||'<li>항목 확인 필요</li>'}</ul></details>`;}
function workCheckpointUsable(plan){if(!plan?.evidenceToken||plan.checkpointInvalid)return false;if(plan.evidenceExpiresAt)return plan.evidenceExpiresAt>Date.now();try{return JSON.parse(atob(plan.evidenceToken.split('.')[0])).exp+86100000>Date.now();}catch{return true;}}
async function fetchWorkPlan(context,plan,fresh=false){return lawRequest('/api/work/plan',{business:context.business,flow:context.key,type:context.outside?'outside':context.key==='extra'?'outside':context.key==='provide'?'provide':'collect',messages:context.messages.slice(-8),manual:context.manual,refresh:fresh,...(workCheckpointUsable(plan)?{evidenceToken:plan.evidenceToken,evidenceRefs:plan.evidenceRefs,evidenceFacts:plan.evidenceFacts}:{})});}
const assistantLabels={collect:'수집·이용',extra:'목적 외 이용',provide:'제3자 제공'};
const workBranchLabel=s=>s.outside?'목적 외 제3자 제공':assistantLabels[s.key];
function useWorkDrafts(result){
 const plan={...result,items:[...(result.items||[])]};
 if(result.legalChecked&&result.retainedItems?.length&&!result.retainedPeriod&&result.retainedItems.every(i=>rnn(i.name))){for(const i of result.retainedItems)if(!plan.items.some(row=>row.name===i.name))plan.items.push({...i,classification:'rnn',required:true,pending:true});plan.retainedItems=[];plan.incomplete=false;}
 for(const row of result.suggestedItems||[])if(!rnn(row.name)&&!plan.items.some(i=>i.name===row.name)&&!(result.retainedItems||[]).some(i=>i.name===row.name)&&!(result.removedItems||[]).includes(row.name))plan.items.push({...row,origin:'draft'});
 if(!plan.period&&!plan.retainedPeriod&&result.suggestedPeriod){plan.period=result.suggestedPeriod;plan.periodOrigin='draft';}
 return plan;
}
function workError(message){
 const detailsStart=message.search(/\s*\[(?:문의|지원) 코드:/);
 const description=detailsStart<0?message:message.slice(0,detailsStart);
 const technical=detailsStart<0?'':message.slice(detailsStart).trim();
 const reference=technical.match(/\[문의 코드:\s*([^;\]\s]+)/)?.[1];
 return `<div class="info warn work-error" role="alert"><p>${safe(description)}${reference?` <small>문의 코드 ${safe(reference)}</small>`:''}</p><button data-work-retry>다시 시도</button></div>`;
}
function workReply(s,answered){
 const plan=s.plan;
 return `${s.error?workError(s.error):''}${s.phase==='more'?`<div class="work-next"><h2>목적 외 이용이나 제3자 제공이 있나요?</h2><p class="muted">다른 목적으로 이용하거나 외부 기관에 제공할 업무가 있다면 이어서 설명해 주세요.</p><div class="actions">${!s.groups.extra?'<button data-work-extra="extra">목적 외 이용이 있어요</button>':''}${!s.groups.provide?'<button data-work-extra="provide">제3자 제공이 있어요</button><button data-work-extra="outside">목적 외 제3자 제공이 있어요</button>':''}<button class="work-create-consent" data-work-finish ${s.busy?'disabled':''}>이 내용으로 동의서 만들기</button></div></div>`:(answered||!s.business&&!s.busy)?`<form data-work-reply aria-busy="${s.busy}"><label class="field"><span>${s.business?'그 밖에 추가로 알려주실 내용 (선택)':'해당 업무를 설명해 주세요'}</span><textarea name="reply" maxlength="1500" ${s.busy?'disabled':''} placeholder="구체적인 업무와 추가로 필요한 항목 등을 적어 주세요. 기관명은 4단계에서 입력할 수 있습니다. 실제 개인의 이름이나 식별번호는 적지 마세요.">${safe(s.inputText||'')}</textarea></label><div class="actions">${plan?`<button class="work-create-consent" type="button" data-work-continue ${s.busy||plan.incomplete?'disabled':''}>${plan.incomplete?'처리 근거 재확인 필요':workNeedsRefresh(s)?'근거 재확인 후 계속':'이 내용으로 동의서 만들기'}</button>`:''}${s.key!=='collect'?`<button type="button" data-work-skip ${s.busy?'disabled':''}>${workBranchLabel(s)} 추가하지 않기</button>`:''}<button class="primary" type="submit" ${s.busy?'disabled':''}>${s.busy?'확인 중…':Object.keys(s.choices||{}).length?'선택한 답변 함께 보내기':s.business?'답변 보내기':'업무 확인하기'}</button></div></form>`:''}`;
}
function workSummary(s){
 const plan=s.plan;
 const previousLaws=plan?.previousGrounds?.length?plan.previousGrounds:[];
 return `<details class="panel work-summary" ${s.summaryOpen?'open':''}><summary>문서에 담길 내용</summary>${s.storageError?'<p class="notice">브라우저 저장을 사용할 수 없어 새로고침하면 내용이 사라질 수 있습니다.</p>':''}${Object.entries(s.groups).map(([k,g])=>`<section><h3>${assistantLabels[k]}</h3>${workSummaryFields(g.purpose,g.items,g.period,{purpose:g.optionalPurpose,period:g.optionalPeriod})}${workGroundsSummary(g,workStale(g))}</section>`).join('')}${plan&&s.phase!=='more'?`<section><h3>${assistantLabels[s.key]}</h3>${workSummaryFields(plan.purpose,workPlanItems(plan),(plan.period||plan.retainedPeriod)+(plan.retainedPeriod&&!plan.period?' (재확인 필요)':''),{purpose:plan.optionalPurpose,period:plan.optionalPeriod})}${workGroundsSummary(plan,workNeedsRefresh(s))}${(plan.incomplete||s.needsRefresh)&&previousLaws.length?`<details class="work-previous-laws"><summary>이전 확인 근거 ${previousLaws.length}개 · 재확인 필요</summary>${previousLaws.map(g=>`<p>${safe(g.cite||g.law)}</p>${g.excerpt?`<blockquote class="law-excerpt">${safe(g.excerpt)}</blockquote>`:''}`).join('')}</details>`:''}${plan.incomplete||s.needsRefresh?'<button data-work-recheck>이전 내용으로 근거 재확인</button>':''}</section>`:''}<p class="muted work-session-note" id="work-session-note">이 탭에서 24시간 동안 복구할 수 있습니다.</p><button data-work-clear ${s.busy?'disabled':''}>대화 지우기</button></details>`;
}
function assistantHTML(){
 const s=workSession;if(!s)return '';
 const turns=s.log.map((m,index)=>`<div class="work-message ${m.role}"><strong>${m.role==='user'?'나':'동의보감 AI'}</strong>${workMessage(m,index===s.log.length-1&&m.role==='assistant'&&!s.busy&&s.phase!=='more')}</div>`).join('');
 const answered=s.log.some(m=>m.role==='assistant');
 return `<div class="trail"><button data-go="0">홈</button> / AI와 대화하며 작성</div><div class="title"><h1>업무를 함께 정리해요</h1><p>대화로 정리한 내용을 1~3단계에 채우고 문서 작성으로 이동합니다.</p></div><div class="work-ai-note" role="note"><span class="work-ai-note-icon" aria-hidden="true">!</span><p><strong>AI는 틀릴 수 있습니다.</strong><span>자동 입력된 항목·보유기간·법적 근거를 확인하고 수정해 주세요.</span></p></div><div class="work-layout ${s.summaryOpen&&answered?'work-layout-expanded':''}"><section class="panel work-chat" aria-label="업무 작성 대화" aria-busy="${s.busy}"><div class="work-stage"><span class="pill">작성 전 대화</span><strong>${s.phase==='more'?'추가 처리 확인':workBranchLabel(s)}</strong></div><div class="work-messages" role="log" tabindex="0" aria-label="작성 대화 기록" aria-live="polite" aria-relevant="additions">${turns}${s.busy?'<div class="work-message assistant work-wait" role="status"><strong>동의보감 AI</strong><p><span class="work-dots" aria-hidden="true"><i></i><i></i><i></i></span> 업무와 공식 법령을 확인하고 있습니다…</p><p id="work-wait-note">확인하는 동안 메시지 입력과 전송을 잠시 사용할 수 없습니다. 완료되면 다시 입력할 수 있습니다.</p></div>':''}</div>${workReply(s,answered)}</section>${answered?workSummary(s):''}</div>`;
}
const workChatResize=new ResizeObserver(([entry])=>{
 const chat=entry.target;
 if(chat.isConnected)chat.parentElement.style.setProperty('--work-chat-height',chat.getBoundingClientRect().height+'px');
});
function observeWorkChat(){
 workChatResize.disconnect();
 const chat=document.querySelector('.work-chat');
 if(!chat)return;
 chat.parentElement.style.setProperty('--work-chat-height',chat.getBoundingClientRect().height+'px');
 workChatResize.observe(chat);
}
function renderAssistant(){
 saveWorkSession();
 if(step!==-1)return;
 const old=document.querySelector('.work-messages'),oldTop=old?.scrollTop,winY=window.scrollY;
 const latest=workSession.log.at(-1),newTurn=latest!==renderAssistant.latest;
 renderAssistant.latest=latest;
 render();
 if(Math.abs(window.scrollY-winY)>1)window.scrollTo(0,winY);
 const log=document.querySelector('.work-messages');
 if(!log)return;
 if(!newTurn){log.scrollTop=oldTop||0;return;}
 const user=[...log.querySelectorAll('.work-message.user')].at(-1);
 if(user)log.scrollTop+=user.getBoundingClientRect().top-log.getBoundingClientRect().top;
 if(latest?.role==='assistant'&&log.getBoundingClientRect().top<0)log.scrollIntoView({block:'start'});
}
async function askWork(text='',fresh=false,display=text){
 const s=workSession;if(!s||s.busy)return;
 if(text){s.inputText='';s.choices={};s.freeAnswers={};s.log.push({role:'user',content:display});s.messages.push({role:'user',content:text});if(!s.business)s.business=text;}
 const checkedManual={...s.manual};
 s.busy=true;s.error='';renderAssistant();
 try{
  const result=await fetchWorkPlan(s,s.plan,fresh);
  if(workSession!==s)return;const old=s.plan;s.plan={...useWorkDrafts(result),previousGrounds:old?.grounds?.length||old?.proposedGrounds?.length?[...(old.grounds||[]),...(old.proposedGrounds||[])]:old?.previousGrounds||[],agency:result.agency||old?.agency||'',checkedAt:result.checkedAt||Date.now(),checkedManual};s.needsRefresh=false;if(old&&!s.plan.items.length&&!result.retainedItems?.length&&!result.removedItems?.length){const retained=[...(old.items||[]),...(old.retainedItems||[])];if(retained.length){s.plan.retainedItems=[...new Map(retained.map(i=>[i.name,i])).values()];s.plan.retainedPeriod=old.period||old.retainedPeriod||'';s.plan.incomplete=true;}}
  const content=[result.reply,...result.questions,...(result.failures?.some(f=>f.reason!=='not_verified')?['일부 공식 원문을 조회하지 못했습니다. 조회되지 않은 근거는 자동 적용하지 않았습니다.']:[])].filter(Boolean).join('\n');s.log.push({role:'assistant',content:String(result.reply||''),...workPlanMessage(s.plan),questions:[...(result.questions||[]),...(result.failures?.some(f=>f.reason!=='not_verified')?['일부 공식 원문을 조회하지 못했습니다. 이전 결과는 보관하고 원문 재확인이 필요한 것으로 표시합니다.']:[])]});s.messages.push({role:'assistant',content:content.slice(0,1500)});
 }catch(e){if(workSession===s){s.error=apiErrorMessage(e);s.needsRefresh=true;if(e.status===409&&s.plan)s.plan.checkpointInvalid=true;}}
 finally{if(workSession===s){s.busy=false;renderAssistant();}}
}
function startWork(business){
 warmPdfPreview();
 if((hasDraftChanges()||workSession)&&!confirm('현재 작성 중인 내용을 AI 대화로 새로 작성하시겠습니까? 기존 챗봇 대화와 이 탭에 24시간 보관되는 저장본도 삭제됩니다.'))return;
 document.querySelector('#quick-create').close();
 workSession={key:'collect',outside:false,phase:'interview',business:'',messages:[],log:[],manual:{},groups:{},plan:null,busy:false,error:''};step=-1;render();window.scrollTo(0,0);askWork(business,true);
}
async function continueWork(){
 const s=workSession;if(!s?.plan||s.busy)return;if(Object.keys(s.choices||{}).length||Object.values(s.freeAnswers||{}).some(answer=>answer.trim())||s.inputText?.trim()){await submitWorkReply(s.inputText||'');if(workSession!==s||s.phase!=='interview'||!s.plan||s.error||s.busy)return;}if(workNeedsRefresh(s)){await askWork();if(workSession!==s||s.error||!s.plan||s.plan.incomplete)return;}const p=s.plan;if(p.incomplete)return;
 const items=[...p.items];for(const name of (s.manual.items||'').split(/[,\n]/).map(standardItemName).filter(Boolean))if(!rnn(name)&&!items.some(i=>i.name===name))items.push({name,required:false,classification:['sensitive','possible'].includes(signal(name))?'sensitive':signal(name)==='unique'?'unique':'general',origin:'user'});
 s.groups[s.key]={...p,items,agency:s.manual.agency||p.agency,recipient:s.manual.recipient||p.recipient,period:p.periodOrigin==='law'?p.period:s.manual.period||p.period,outside:s.outside,context:{business:s.business,key:s.key,outside:s.outside,messages:s.messages,manual:{...s.manual}}};s.phase='more';s.log.push({role:'assistant',content:assistantLabels[s.key]+' 내용을 정리했습니다. 목적 외 이용이나 제3자 제공이 있는지 확인해 주세요.'});renderAssistant();
}
async function finishWork(){
 const s=workSession;if(!s||s.phase!=='more'||s.busy)return;
 for(const [key,group] of Object.entries(s.groups))if(workStale(group)){s.busy=true;renderAssistant();let next;try{next=useWorkDrafts(await fetchWorkPlan(group.context||{...s,key,business:group.purpose},group));if(next.incomplete)throw new Error('이전 내용을 보관하고 있습니다. 원문 재확인 후 문서로 이동해 주세요.');s.groups[key]={...group,...useWorkDrafts(next),agency:next.agency||group.agency,context:group.context,checkedAt:Date.now()};}catch(error){const context=group.context||{};Object.assign(s,{key,business:context.business||group.purpose,messages:context.messages||[],manual:context.manual||{},outside:group.outside,phase:'interview',plan:next||group,needsRefresh:true});s.error=apiErrorMessage(error);s.busy=false;renderAssistant();return;}s.busy=false;}

 state=newDraft();state.autoDraft=true;state.titlePurpose=s.groups.collect?.shortPurpose||'';state.autoDraftWarnings=[];
 lawSearch={busy:false,candidates:[],error:'',note:'',mode:'live',rejected:[],version:lawSearch.version+1};freshLawPicker();editorOpen=false;
 for(const [key,plan] of Object.entries(s.groups)){
  const g=state.groups[key];g.enabled=true;g.purpose=plan.purpose;g.period=plan.period;g.optionalPurpose=plan.optionalPurpose||'';g.optionalPeriod=plan.optionalPeriod||'';g.recipient=plan.recipient;g.outside=plan.outside;g.aiDraft=plan.periodOrigin==='draft'||plan.items.some(i=>i.origin==='draft');if(plan.agency)state.agency=plan.agency;
  for(const row of plan.items){const i=add(key,row.name,row.required);i.kind=row.classification==='rnn'?'unique':row.classification;}
  const bundleId=id(),supplementCodes=['residentLaw','sensitiveLaw','uniqueLaw'];
  const pushGround=(proof,ids,pending)=>{if(ids.length)state.grounds.push({...proof,applicationPending:pending,id:id(),bundleId,ids,conditionsConfirmed:!pending,authorityConfirmed:!pending,specific:proof.basisCode==='residentLaw'&&!pending,bundleSupplement:!pending&&supplementCodes.includes(proof.basisCode)});};
  for(const proof of [...plan.grounds,...(plan.proposedGrounds||[])]){
   const targets=g.items.filter(i=>proof.itemNames.map(standardItemName).includes(i.name));
   // A verified general ground applies to general items even while the AI marks it pending;
   // resident numbers and sensitive or unique identifiers still need confirmation in step 3.
   if(!proof.applicationPending||supplementCodes.includes(proof.basisCode)){pushGround(proof,targets.map(i=>i.id),Boolean(proof.applicationPending));continue;}
   pushGround(proof,targets.filter(i=>i.kind==='general').map(i=>i.id),false);
   pushGround(proof,targets.filter(i=>i.kind!=='general').map(i=>i.id),true);
  }
  if(plan.items.some(i=>i.pending)||(plan.proposedGrounds||[]).length)state.autoDraftWarnings.push(assistantLabels[key]+' 관련 근거와 항목을 3단계에서 확인·수정할 수 있습니다.');
  if(!g.items.length||!g.period)state.autoDraftWarnings.push(assistantLabels[key]+' 항목·보유기간 중 확인하지 못한 내용이 있습니다.');
 }
 syncGrounds();const target=unresolvedRnn().length?3:4;reached=target;lawSearch.inputSnapshot=lawInputSnapshot();lawSearch.reviewed=state.grounds.length>0;workSession=null;clearWorkSession();await go(target);if(target===3)feedback('주민등록번호 항목과 조회된 관련 근거를 입력했습니다. 적용할 근거는 이 화면에서 수정할 수 있습니다.');
}
function assistantDraftFields(){
 const groups=Object.entries(state.groups).filter(([key,g])=>g.enabled&&(!g.items.length||!g.period.trim()||!g.purpose.trim()||key==='provide'&&!g.recipient.trim()));
 if(!groups.length)return '';
 return `<details class="auto-draft-fields" data-auto-fields open><summary>미입력 내용 확인·입력</summary><p class="muted">이미 입력된 항목·목적·기간은 <button data-go="1">1단계에서 수정</button>할 수 있습니다.</p>${groups.map(([key,g])=>`<fieldset><legend>${groupNames[key]}</legend>${!g.items.length?`<label class="field"><span>개인정보 항목 (쉼표로 구분)</span><input data-work-items="${key}" value=""></label>`:''}${!g.purpose.trim()?field('처리 목적',`groups.${key}.purpose`,g.purpose,'업무 목적',true,true):''}${!g.period.trim()?field('보유 및 이용기간',`groups.${key}.period`,g.period,'확인 후 입력',false,true):''}${key==='provide'&&!g.recipient.trim()?field('제공받는 기관',`groups.${key}.recipient`,g.recipient,'제공받는 기관',false,true):''}</fieldset>`).join('')}</details>`;
}
document.addEventListener('submit',e=>{if(e.target.matches('[data-work-home]')){e.preventDefault();const value=e.target.elements.business.value.trim();if(value.length>=4)startWork(value);}if(e.target.matches('[data-work-reply]')){e.preventDefault();const value=e.target.elements.reply.value.trim();submitWorkReply(value);}});
document.addEventListener('input',e=>{const detail=e.target.dataset.workDetail;if(detail!==undefined&&workSession){const s=workSession;if(detail.startsWith('free:')){s.freeAnswers||={};s.freeAnswers[e.target.dataset.workQuestion]=e.target.value;}else if(s.choices?.[detail])s.choices[detail].detail=e.target.value;s.lastActivity=Date.now();clearTimeout(workSaveTimer);workSaveTimer=setTimeout(saveWorkSession,300);return;}if(workSession&&e.target.matches('[data-work-reply] textarea')){workSession.lastActivity=Date.now();workSession.inputText=e.target.value;clearTimeout(workSaveTimer);workSaveTimer=setTimeout(saveWorkSession,300);}});
document.addEventListener('change',e=>{const key=e.target.dataset.workItems;if(!key)return;const g=state.groups[key],old=[...g.items],names=[...new Set(e.target.value.split(/[,\n]/).map(standardItemName).filter(Boolean))];g.items=[];for(const name of names){const existing=old.find(i=>i.name===name);if(existing)g.items.push(existing);else add(key,name);}invalidateItems([...old,...g.items]);refreshPreview();});
function resetWorkBranch(s,key,outside=false){
 Object.assign(s,{key,outside,business:'',messages:[],plan:null,manual:{agency:s.manual?.agency||s.groups.collect?.agency||''},phase:'interview',
  error:'',inputText:'',choices:{},freeAnswers:{},needsRefresh:false});
}
function skipWorkBranch(text=''){
 const s=workSession;
 if(!s||s.busy||s.phase!=='interview'||s.key==='collect')return;
 const label=workBranchLabel(s);
 if(text)s.log.push({role:'user',content:text});
 resetWorkBranch(s,'collect');
 s.phase='more';
 s.log.push({role:'assistant',content:label+'은 추가하지 않았습니다. 지금까지 정리한 내용으로 동의서를 만들 수 있습니다.'});
 renderAssistant();
 document.querySelector('[data-work-finish]')?.focus();
}
function isWorkBranchCancellation(text,s){
 if(s.phase!=='interview'||s.key==='collect')return false;
 const value=text.normalize('NFKC').trim().replace(/^(?:아니요|아뇨|아니)[,!.\s]+/,'').replace(/[.!?。！？~\s]+$/,'');
 if(!s.business&&/^(?:아니요|아뇨|아니)$/.test(value))return true;
 if(/^(?:(?:제가|버튼을|이걸|이것을|방금)\s+)*(?:실수로|잘못)\s*(?:(?:눌렀|선택했|클릭했)(?:습니다|어요|네요|어)|눌러서요|누른\s*것\s*같(?:아요|습니다))$/.test(value))return true;
 const topic=s.outside?/^목적\s*외\s*제공/:s.key==='extra'?/^목적\s*외\s*이용/:/^(?:제\s*3\s*자\s*)?제공/;
 const subject=value.match(topic)||value.match(/^(?:해당\s*(?:업무|사항)|그런\s*(?:것|건|업무))/);
 const answer=subject?value.slice(subject[0].length).replace(/^[은는이가을를]?\s*/,''):value;
 return Boolean((subject||!s.business)&&/^(?:없(?:습니다|어요|어|네요|음|다)|없는\s*것\s*같(?:습니다|아요|네요|아|다)|하지\s*않(?:습니다|아요|아)|안\s*(?:해요|합니다|해)|해당\s*(?:사항\s*)?없음)$/.test(answer));
}
document.addEventListener('toggle',e=>{
 if(workSession&&e.target.isConnected&&e.target.matches('.work-summary')&&Boolean(workSession.summaryOpen)!==e.target.open){
  workSession.summaryOpen=e.target.open;e.target.closest('.work-layout').classList.toggle('work-layout-expanded',e.target.open);saveWorkSession();
 }
},true);
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 const d=el.dataset,s=workSession;
 if('workContinue'in d)continueWork();
 if('workFinish'in d)finishWork();
 if('workSkip'in d)skipWorkBranch();
 if('workRetry'in d||'workRecheck'in d)askWork('',true);
 if('workClear'in d&&s&&!s.busy&&confirm('이 탭에 보관된 대화와 초안을 지우시겠습니까?')){workSession=null;clearWorkSession();step=0;render();}
 if(d.workExtra&&s&&!s.busy&&s.phase==='more'){
  resetWorkBranch(s,d.workExtra==='outside'?'provide':d.workExtra,d.workExtra==='outside');
  s.log.push({role:'assistant',content:workBranchLabel(s)+' 업무를 설명해 주세요.'});renderAssistant();
  document.querySelector('[data-work-reply] textarea')?.focus();
 }
});

window.addEventListener('pagehide',()=>saveWorkSession(false));

function workKeepReply(text){return /^(?:(?:네|예)[,. ]*)?(?:(?:모두 |둘 다 )?그대로(?: 사용| 유지| 진행)?(?:하겠습니다|합니다|할게요|해주세요|해 주세요)?|현재 (?:항목|내용|기간)(?:을|은)? (?:그대로 )?(?:유지|사용)(?:합니다|하겠습니다|할게요)?|(?:변경|수정)(?:\s*(?:사항|할 내용))?(?:은|이)?\s*없(?:습니다|어요)|추가(?:할 항목)? 없(?:습니다|어요))[.! ]*$/.test(text.trim());}
async function submitWorkReply(text=''){
 const s=workSession;if(!s||s.busy)return;
 if(isWorkBranchCancellation(text,s)){skipWorkBranch(text);return;}
 const choices=Object.values(s.choices||{});const missing=choices.find(c=>c.kind!=='generic'&&!c.keep&&!(c.detail||'').trim());if(missing&&!text.trim()){s.error=({period:'변경할 보유 및 이용기간',items:'추가·삭제할 개인정보 항목',optionalPeriod:'선택 항목 보유 및 이용기간',optionalPurpose:'선택 항목 이용 목적'}[missing.kind]||'추가 내용')+'을 해당 질문 아래 칸에 입력해 주세요.';renderAssistant();document.querySelector(`[data-work-detail="${missing.kind}"]`)?.focus();return;}
 const withDetail=c=>{const detail=(c.detail||'').trim();if(!detail)return c.text;if(c.kind==='period')return `보유 및 이용기간: ${detail}. 이 기간으로 변경합니다.`;if(c.kind==='items')return `개인정보 항목 변경: ${detail}`;if(c.kind==='optionalPeriod')return `선택 항목 보유 및 이용기간: ${detail}. 이 기간으로 변경합니다.`;if(c.kind==='optionalPurpose')return `선택 항목 이용 목적: ${detail}. 이 목적으로 변경합니다.`;return c.text+'\n추가 내용: '+detail;};
 const free=Object.entries(s.freeAnswers||{}).filter(([,v])=>v.trim()).map(([q,v])=>`질문: ${q}\n답변: ${v.trim()}`);
 const choiceText=[...choices.map(withDetail),...free].join('\n');const combined=[choiceText,text].filter(Boolean).join('\n');if(!combined)return;
 const localOnly=s.plan&&!workNeedsRefresh(s)&&!s.plan.incomplete&&!s.plan.checkpointInvalid&&(!text||workKeepReply(text))&&!free.length&&choices.every(c=>c.keep&&!(c.detail||'').trim())&& (choices.length||workKeepReply(text));
 const display=[...choices.map(c=>[workQuestionText(c.question),c.label||c.choice,(c.detail||'').trim()].filter(Boolean).join(' ')),
  ...Object.entries(s.freeAnswers||{}).filter(([,v])=>v.trim()).map(([q,v])=>workQuestionText(q)+' '+v.trim()),text].filter(Boolean).join('\n');
 if(!localOnly)return askWork(combined,false,display);
 const kinds=new Set(choices.map(c=>c.kind));if(text&&workKeepReply(text)){for(const q of s.log.at(-1)?.questions||[]){const kind=workBinaryKind(q,workQuestionTitle(q));if(['items','period'].includes(kind))kinds.add(kind);}}
 s.log.push({role:'user',content:display});s.messages.push({role:'user',content:combined});const last=[...s.log].reverse().find(m=>m.role==='assistant');const questions=(last?.questions||[]).filter(q=>!kinds.has(workBinaryKind(q,workQuestionTitle(q))));s.plan.questions=questions;s.log.push({role:'assistant',content:'선택한 내용을 그대로 유지했습니다.'+(!questions.length?'\n추가로 확인할 질문은 없습니다. 왼쪽 아래 ‘이 내용으로 동의서 만들기’를 누르면 문서 작성으로 이동합니다.':''),questions,...workPlanMessage(s.plan)});s.messages.push({role:'assistant',content:'항목·기간의 유지 답변을 반영했습니다.'});s.choices={};s.freeAnswers={};s.inputText='';s.error='';renderAssistant();
}
document.addEventListener('click',e=>{const button=e.target.closest('[data-work-choice]');if(!button||!workSession||workSession.busy)return;const s=workSession,choice=button.dataset.workChoice,kind=button.dataset.workChoiceKind,p=s.plan,q=button.dataset.workQuestion;const optionalField=kind==='optionalPeriod'?['보유 및 이용기간','기간',p?.optionalPeriod]:kind==='optionalPurpose'?['이용 목적','목적',p?.optionalPurpose]:null;const keep=kind!=='generic'&&choice==='O';
 const text=optionalField?(keep?(optionalField[2]?`선택 항목 ${optionalField[0]}: ${optionalField[2]}. 이 ${optionalField[1]}으로 적용합니다.`:`선택 항목 ${optionalField[0]}: 필수 항목과 같은 ${optionalField[1]}을 적용합니다.`):`선택 항목 ${optionalField[0]}을 변경합니다.`):kind==='period'?(keep?`보유 및 이용기간: ${p.period}. 현재 기간을 그대로 사용합니다.`:'보유 및 이용기간을 변경합니다.'):kind==='items'?(keep?`개인정보 항목: ${workPlanItems(p).map(i=>i.name).join(', ')}. 현재 항목을 그대로 사용합니다.`:'개인정보 항목을 변경합니다.'):(()=>{const options=workChoiceOptions(q);return `질문: ${q}\n답변: ${options?(choice==='O'?options[0]:options[1]):choice==='O'?'O (예, 맞습니다)':'X (아니요, 아닙니다)'}`;})();
 s.choices||={};const key=kind==='generic'?q:kind;s.choices[key]={choice,kind,keep,text,question:q,label:button.textContent.trim().replace(' · ',' '),detail:keep?'':s.choices[key]?.detail||''};s.error='';renderAssistant();if(workNeedsDetail(q,kind,choice))document.querySelector(`[data-work-detail="${CSS.escape(key)}"]`)?.focus();
});
