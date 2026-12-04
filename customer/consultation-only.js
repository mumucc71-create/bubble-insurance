const introEscape=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const introSettings={phone:'010-8987-2402',photoUrl:'https://sateconomy.co.kr/news/data/20230703/p1065585622499802_432_thum.jpg',photoCaption:'2023년 7월 3일, 보험금 지급 관련 집회. 보험사명 모자이크 처리. 사진: 토요경제 김자혜 기자.'};
const introPages={
 greeting:{title:'안녕하세요.',body:'CJ온스타일 AI 상담사입니다.\n고객님, 바쁘실 테니 짧게 안내드리겠습니다.',avatar:true,next:'phonePurpose'},
 phonePurpose:{title:'고객님 제가 전화드린 이유는 보험을 가입하게 하기 위함이 아닙니다.',body:'다음 그림을 잘 보세요.',next:'protest'},
 permission:{title:'지난번 안내를 기억하시나요?',body:'얼마 전 CJ에서 보험 혜택 안내를 위해 전화드린 것 기억나시나요?',options:[['benefit','네, 기억나요'],['benefit','잘 기억나지 않아요']]},
 benefit:{title:'고객님께 도움이 되는 상담을 위해',body:'오늘 바로 보험 가입을 결정해 달라는 말씀을 드리려는 것은 아닙니다.\n고객님께 도움이 되는 컨설팅을 안내드리겠습니다.',next:'protest'},
 broadcast:{title:'흥국화재 10억 통장 방송을\n보고 신청하셨군요.',body:'이 상품에 관심을 가지신 이유가 있으실까요?',options:[['broadcastReason','보장 내용이 궁금해요'],['broadcastReason','보험료가 궁금해요'],['broadcastReason','기존 보험과 비교하고 싶어요'],['broadcastReason','설명을 듣고 싶어요']]},
 broadcastReason:{title:'그렇군요, 고객님.',body:'기존에 가입 중인 보험도 있으실 테고, 방송에서 보신 상품이 고객님께 맞는지 판단하기 어려우실 수 있잖아요.\n고객님 눈으로 직접 보시고 판단하실 수 있도록 도와드리겠습니다.',next:'protest'},
 protest:{title:'이 그림을 잘 보세요.',body:'보험료를 내고도 보험금 지급 문제로 보험사 앞에서 시위하는 모습을 뉴스에서 보신 적 있으세요?',photo:true,next:'purpose'},
 purpose:{title:'보험을 눈으로 볼 수 있게 해드립니다',body:'CJ 전문 상담사는 고객님께서 이런 어려움을 겪지 않도록, 컨설팅을 통해 보험을 눈으로 보고 판단하실 수 있게 도와드리는 일을 하고 있습니다.',next:'decision'},
 decision:{title:'어떻게 상담을\n이어가시겠어요?',body:'',options:[['avoidTrouble','AI 상담사와 계속 상담하기'],['connectAdvisor','CJ 상담사 연결하기']],proposal:true},
 proposal:{title:'제안서만 먼저 받고 싶으시군요.',body:'고객님의 상황을 모르는 상태에서는 맞춤 설계를 해드리기 어렵습니다.\n직접 뵙고 설명을 들으시면서, 필요한 보장을 고객님이 이해하고 선택하실 수 있도록 도와드리겠습니다.\n계약 여부는 설명을 들으신 뒤 결정하시면 됩니다.',options:[['avoidTrouble','AI 상담사와 계속 상담하기'],['connectAdvisor','CJ 상담사 연결하기']]},
 avoidTrouble:{title:'어떻게 해야 이런 일을 안 당할까요?',body:'',photo:true,next:'oldNewPolicy'},
 oldNewPolicy:{title:'옛날 보험과 지금 보험의 차이',body:'과거 일부 보험에는 보험금 지급 조건이 모호하거나 해석에 따라 보험금을 받기 어려운 약관 문구가 있었습니다.\n\n금융감독원은 소비자에게 불리하거나 이해하기 어려운 약관을 지속적으로 개선해 왔습니다.\n\n하지만 오래전에 가입한 보험에는 개선 전 약관이 남아 있을 수 있습니다. 가입 시기와 상품에 따라 적용 기준이 다르므로, 내 보험의 실제 보장 조건을 확인하는 것이 중요합니다.\n\n오래된 보험이라고 모두 나쁜 것은 아닙니다.\n\n고객님의 보험은 안전한지 직접 확인하실 수 있도록 도와드립니다.',options:[['noPurchase','AI 상담사와 계속 상담하기'],['connectAdvisor','CJ 상담사 연결하기']]},
 noPurchase:{title:'보험 가입을 꼭 해야 하나요?',body:'아니요. 기본적으로 상담을 진행합니다. 보험 가입 여부는 고객님께서 결정하시면 됩니다.',next:'selfDesign'},
 selfDesign:{title:'고객님께 이득이라고 판단되신다면',body:'상담신청을 해주세요.',options:[['proposalLearning','AI 상담사와 계속 상담하기'],['connectAdvisor','CJ 상담사 연결하기']]},
 proposalLearning:{title:'제안서를 미리 받을 수 있나요?',body:'아니요. 이제는 설계를 의뢰할 때마다 다른 사람의 판단에만 의존하지 않으셔도 됩니다.\n\n잘된 설계와 부족한 설계를 고객님께서 한눈에 구분하실 수 있도록 도와드립니다.',next:'visualDesign'},
 visualDesign:{title:'고객님께 이득이라고 판단되신다면',body:'상담신청을 해주세요.',next:'trustedDesign'},
 trustedDesign:{title:'아직도 가족이나 지인이라는 이유만으로 보험을 선택하시나요?',body:'가까운 사람의 추천이라도 큰돈이 들어가는 보험인 만큼, 고객님께 필요한 보장인지 직접 확인해 보세요.',next:'lastingDesign'},
 lastingDesign:{title:'어떤 설계사가 찾아와도 쉽게 흔들리지 않을 만큼 탄탄한 보험을 구경하고 싶으신가요?',body:'고객님께 필요한 보장과 보험료를 직접 비교하고 판단해 보세요.',options:[['connectAdvisor','CJ 상담사 연결하기']]},
 connectAdvisor:{title:'CJ 상담사 연결하기',body:'편하신 상담 방법을 선택해 주세요.',options:[['directCall','직접 전화하기'],['callbackRequest','예약 남기기']]}
};
let introKey='greeting',introHistory=[];
try{const saved=JSON.parse(sessionStorage.getItem('consultMeetingIntroNextV2')||'null');if(saved?.key==='judgment')saved.key='decision';if(saved&&['callbackRequest','meeting','meetingRequest'].includes(saved.key))saved.key='connectAdvisor';if(saved&&["checklist","cancerBasic","cancerRepeat","cancerTreatment","vascularScope","circulatoryTreatment"].includes(saved.key))saved.key='lastingDesign';if(saved&&introPages[saved.key]){introKey=saved.key;introHistory=(saved.history||[]).filter(k=>introPages[k]);}}catch{}
const introScreen=document.createElement('section');introScreen.id='introScreen';introScreen.className='intro-screen';introScreen.setAttribute('aria-label','CJ온스타일 AI 상담사 소개');document.querySelector('header').after(introScreen);



const intakeQuestions=[["surveyTarget","상담 대상 유형을 선택해 주세요.",["개인","사업자","개인 + 사업자"],false],["surveyPeople","가장 걱정되는 대상을 모두 선택해 주세요.",["나 자신","배우자","자녀","부모","회사","직원","가족 전체","특별히 없음"],true],["surveyRisks","개인적으로 가장 걱정되는 위험을 모두 선택해 주세요.",["사망 후 가족 생활비","암","뇌질환","심장질환","치매","간병","실손 부족","수술비","입원비","아프면 생활비 감소","교통사고","상해·골절","특별히 없음"],true],["surveyFamily","가족 책임과 관련해 해당되는 것을 모두 선택해 주세요.",["미성년 자녀가 있음","배우자 생활비가 걱정됨","부모 부양이 있음","자녀 교육비가 걱정됨","내가 사망하면 가족이 걱정됨","내가 아프면 가족 수입이 줄어듦","해당 없음"],true],["surveyCarer","내가 장기간 아프거나 간병이 필요하면 누가 돌봐줄 수 있나요?",["배우자","자녀","부모","형제자매","전문 간병인","간병할 사람 없음","잘 모름"],true],["surveyIncome","아프거나 다쳐서 3~6개월 일을 못 하면 생활비가 줄어드나요?",["크게 줄어든다","조금 줄어든다","영향 거의 없음","잘 모름"],false],["surveyHistory","보험 상담에 참고할 가족력을 모두 선택해 주세요.",["암 가족력","뇌질환 가족력","심장질환 가족력","치매 가족력","당뇨 가족력","정신질환 가족력","특별히 없음","잘 모름"],true],["surveyAccident","사고나 상해 위험과 관련해 해당되는 것을 모두 선택해 주세요.",["운전을 자주 함","장거리 운전","오토바이","위험한 직업","기계·공장","건설·고소작업","직원 사고 우려","골절·상해가 걱정됨","특별히 없음"],true],["surveyExisting","현재 준비되어 있는 보험을 모두 선택해 주세요.",["실손","암보험","뇌·심장","수술비","입원비","운전자","상해","간병·치매","사망보장","보험 없음","잘 모름"],true],["surveyDirection","보험 설계에서 선호하는 방향을 모두 선택해 주세요.",["저렴한 기본형","진단비 중심","통합치료비 중심","수술비 중심","간병","실손 보완","사망보장","운전자","상해·골절","종합 보장형","잘 모름"],true],["budget","월 보험료는 어느 정도가 편하신가요?",["3만원 이하","5만원 이하","10만원 이하","15만원 이하","20만원 이하","30만원 이상","제한 없음","아직 모름"],false]];
let intake=null;
let identifierEnabled=false;
const countBanner=document.createElement('p');
countBanner.id='applicationCountBanner';countBanner.hidden=true;
countBanner.style.cssText='margin:8px auto 0;text-align:center;color:#ffb4d6;font-weight:700;font-size:14px;';
document.querySelector('header').after(countBanner);
async function refreshApplicationCount(){try{const res=await fetch('https://isnhhkqorpntnsepiixw.supabase.co/functions/v1/insurance-api/api/application-count',{cache:'no-store'});const d=await res.json();if(!res.ok||!Number.isInteger(d.manual)||!Number.isInteger(d.online))return;countBanner.textContent='누적 상담 신청 '+(d.manual+d.online).toLocaleString('ko-KR')+'건';countBanner.hidden=false;}catch{}}
async function checkIdentifierConfig(){try{const r=await fetch('https://isnhhkqorpntnsepiixw.supabase.co/functions/v1/insurance-api/api/insurance-identifier-config',{cache:'no-store'});const d=await r.json();identifierEnabled=r.ok&&d.enabled===true;}catch{identifierEnabled=false;}}
refreshApplicationCount();checkIdentifierConfig();
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshApplicationCount();checkIdentifierConfig();}});
setInterval(()=>{if(!document.hidden)refreshApplicationCount();},30000);

const intakeKinds={direct:'직접 전화하기',callback:'예약 남기기'};
const escIntake=introEscape;
async function startIntake(kind){
 await checkIdentifierConfig();
 intake={kind,phase:'identity',index:0,name:'',birthDate:'',rrn:'',identifierConsent:false,identifierEnabled,answers:{},consent:false,sensitiveConsent:false,id:crypto.randomUUID()};
 showIntake();
}
function showIntake(){
 const d=intake;if(!d)return;
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 const last=new Date(Date.now()+9*3600000+90*86400000).toISOString().slice(0,10);
 const style='style="display:grid;gap:12px;text-align:left;width:100%"';
 const back='<button type="button" class="intro-back" data-intake-back>이전</button>';
 let content='';
 if(d.phase==='identity'){
  content=`<h1>상담 전 고객 정보</h1><form id="intakeIdentity" ${style}><label class="field">이름<input name="name" required maxlength="60" autocomplete="name" value="${escIntake(d.name)}"></label>${d.identifierEnabled?`<label class="field">주민등록번호 (선택)<input name="rrn" type="text" inputmode="numeric" autocomplete="off" maxlength="14" pattern="[0-9]{6}-[0-9]{7}" placeholder="000000-0000000" ${d.identifierConsent?'':'disabled'} value="${escIntake(d.identifierConsent?d.rrn:'')}"></label><label style="display:flex;gap:8px;align-items:flex-start;font-size:.9rem"><input type="checkbox" name="identifierConsent" ${d.identifierConsent?'checked':''} style="width:auto;flex:none"><span>보험 가입설계 및 기존 보험 가입내역 조회·보장분석을 위한 주민등록번호 처리에 동의합니다. 동의하지 않으면 주민등록번호를 이용한 가입설계 및 보장분석은 진행할 수 없습니다. 일반 상담과 예약은 가능합니다.</span></label>`:`<label class="field">주민등록번호 (현재 입력 불가)<input type="text" disabled placeholder="000000-0000000" aria-label="주민등록번호 입력 불가"></label><label style="display:flex;gap:8px;align-items:flex-start;font-size:.9rem"><input type="checkbox" disabled style="width:auto;flex:none"><span>보험 가입설계 및 기존 보험 가입내역 조회·보장분석을 위한 주민등록번호 처리 동의 (현재 이용 불가)</span></label>`}${d.identifierEnabled?`<p class="hint" style="margin:0">주민등록번호를 제공하지 않으셔도 상담 신청이 가능합니다. 다만 직접 만나 보험 가입내역을 조회할 경우 상담 시간이 더 소요될 수 있습니다.</p>`:`<p class="hint" style="margin:0">보험 가입내역은 상담 시 보험사의 본인확인 절차를 통해 확인해 주세요.</p>`}<label style="display:flex;gap:8px;align-items:flex-start;font-size:.9rem"><input type="checkbox" name="consent" required ${d.consent?'checked':''} style="width:auto;flex:none"><span>상담 준비 및 예약을 위해 상담 담당자가 이름, 설문 답변 및 예약 시 연락처와 희망 일시를 수집·이용하는 데 동의합니다. 상담 처리 목적으로 사용하며 목적이 달성되면 파기합니다. 동의하지 않을 권리가 있으며, 동의하지 않으면 이 양식으로 접수할 수 없습니다.</span></label><button class="primary" type="submit">다음</button></form>${back}`;
 }else if(d.phase==='survey'){
  const [key,title,opts,multi]=intakeQuestions[d.index];const values=Array.isArray(d.answers[key])?d.answers[key]:[d.answers[key]];
  const options=opts.map(v=>`<label class="choice"><input type="${multi?'checkbox':'radio'}" name="answer" value="${escIntake(v)}" ${values.includes(v)?'checked':''}><span>${escIntake(v)}</span></label>`).join('');
  const sensitive=key==='surveyHistory';
  const consent=sensitive?`<label style="display:flex;gap:8px;align-items:flex-start;font-size:.9rem"><input type="checkbox" name="sensitiveConsent" ${d.sensitiveConsent?'checked':''} style="width:auto;flex:none"><span>가족력에 관한 건강정보를 보험 상담 준비를 위해 별도로 수집·이용하는 데 동의합니다. 동의하지 않아도 이 문항을 건너뛸 수 있습니다. 상담 목적이 달성되면 파기합니다.</span></label>`:'';
  content=`<h1>보험 분석 상담</h1><p>${d.index+1} / ${intakeQuestions.length}</p><div class="track"><div style="width:${(d.index+1)/intakeQuestions.length*100}%;height:100%;background:#ff91c4"></div></div><form id="intakeSurvey" ${style}><p style="font-weight:bold">${escIntake(title)}${multi?' (복수 선택)':''}</p>${consent}<div class="choices" id="intakeAnswers" ${sensitive&&!d.sensitiveConsent?'hidden':''}>${options}</div><p id="intakeError" role="alert"></p><button class="primary" type="submit">${d.index===intakeQuestions.length-1?'상담 요청 확인':'다음'}</button></form>${back}`;
 }else if(d.phase==='finish'){
  const slots=['09:00~11:00','11:00~13:00','13:00~15:00','15:00~17:00','17:00~19:00'];
  const booking=d.kind==='direct'?'':`<label class="field">연락처<input name="phone" type="tel" required maxlength="13" autocomplete="tel" value="${escIntake(d.phone||'')}" placeholder="010-0000-0000"></label><label class="field">희망 날짜<input name="date" type="date" min="${today}" max="${last}" required value="${escIntake(d.date||'')}"></label><label class="field">희망 시간대<select name="slot" required><option value="">시간대를 선택해 주세요</option>${slots.map(s=>`<option value="${s}" ${d.slot===s?'selected':''}>${s}</option>`).join('')}</select></label>`;
  content=`<h1>${intakeKinds[d.kind]}</h1><p>설문 작성을 완료했습니다. ${d.kind==='direct'?'상담 요청을 접수한 후 전화할 수 있습니다.':'편하신 날짜와 시간대를 선택해 주세요.'}</p><form id="intakeFinish" ${style}>${booking}<button class="primary" type="submit">${d.kind==='direct'?'설문 제출하기':'상담 예약 접수하기'}</button><p id="intakeError" role="status"></p></form>${back}`;
 }else{
  content=`<h1>${d.kind==='direct'?'설문 제출 완료':'상담 예약 요청 접수 완료'}</h1><p>${d.kind==='direct'?'아래 버튼을 누르면 담당자에게 전화할 수 있습니다.':'담당자가 연락드릴 예정입니다. 상담 일시는 담당자와 확인해 주세요.'}</p>${d.kind==='direct'?'<div class="intro-actions"><a class="primary" href="tel:'+introSettings.phone+'">바로 전화</a></div>':''}<button class="intro-back" type="button" data-intake-close>상담 안내로 돌아가기</button>`;
 }
 introScreen.innerHTML='<article class="intro-card">'+content+'</article>';
 introScreen.querySelector('h1')?.focus({preventScroll:true});
}
introScreen.addEventListener('input',e=>{if(e.target.name==='birthDate'){e.target.setCustomValidity('');e.target.value=e.target.value.replace(/[^0-9]/g,'').slice(0,8);}else if(e.target.name==='rrn'){e.target.setCustomValidity('');const n=e.target.value.replace(/[^0-9]/g,'').slice(0,13);e.target.value=n.length>6?n.slice(0,6)+'-'+n.slice(6):n;}});
introScreen.addEventListener('change',e=>{
 if(e.target.name==='identifierConsent'){const field=introScreen.querySelector('[name=rrn]');if(field&&intake?.identifierEnabled){field.setCustomValidity('');field.disabled=!e.target.checked;intake.identifierConsent=e.target.checked;if(!e.target.checked){field.value='';intake.rrn='';}}return;}if(!intake||intake.phase!=='survey')return;
 if(e.target.name==='sensitiveConsent'){intake.sensitiveConsent=e.target.checked;const box=introScreen.querySelector('#intakeAnswers');box.hidden=!e.target.checked;if(!e.target.checked){delete intake.answers.surveyHistory;box.querySelectorAll('input').forEach(el=>el.checked=false);}return;}
 if(e.target.name!=='answer'||e.target.type!=='checkbox'||!e.target.checked)return;
 const exclusive=new Set(['특별히 없음','해당 없음','잘 모름','보험 없음','간병할 사람 없음']);
 introScreen.querySelectorAll('input[name="answer"]').forEach(el=>{if(el!==e.target&&(exclusive.has(el.value)||exclusive.has(e.target.value)))el.checked=false;});
});
introScreen.addEventListener('click',e=>{
 if(!intake)return;
 if(e.target.closest('[data-intake-close]')){intake=null;showIntro();return;}
 if(!e.target.closest('[data-intake-back]'))return;
 if(intake.phase==='identity'){intake=null;showIntro();return;}
 if(intake.phase==='finish'){intake.phase='survey';intake.index=intakeQuestions.length-1;}
 else if(intake.phase==='survey'){if(intake.index>0)intake.index--;else intake.phase='identity';}
 showIntake();
});
introScreen.addEventListener('submit',async e=>{
 if(!intake)return;const f=e.target;if(!['intakeIdentity','intakeSurvey','intakeFinish'].includes(f.id))return;
 e.preventDefault();const d=intake,v=new FormData(f);
 if(f.id==='intakeIdentity'){d.name=String(v.get('name')||'').trim();if(!d.name)return;d.birthDate='';d.rrn=d.identifierEnabled?String(v.get('rrn')||''):'';d.identifierConsent=Boolean(d.rrn)&&v.get('identifierConsent')==='on';if(d.rrn&&(!/^\d{6}-\d{7}$/.test(d.rrn)||!d.identifierConsent)){const field=f.elements.rrn;field.setCustomValidity('주민등록번호 13자리와 조회 동의를 확인해 주세요. 입력하지 않고 진행하셔도 됩니다.');field.reportValidity();return;}d.consent=v.get('consent')==='on';if(!d.consent)return;d.phase='survey';d.index=0;showIntake();return;}
 if(f.id==='intakeSurvey'){
  const [key,,opts,multi]=intakeQuestions[d.index];const a=v.getAll('answer').filter(x=>opts.includes(x));
  if(key==='surveyHistory'&&!d.sensitiveConsent){delete d.answers[key];}
  else if(!a.length){f.querySelector('#intakeError').textContent='답변을 선택해 주세요.';return;}
  else d.answers[key]=multi?a:a[0];
  if(d.index<intakeQuestions.length-1)d.index++;else d.phase='finish';
  showIntake();return;
 }
 const button=f.querySelector('button[type="submit"]'),status=f.querySelector('#intakeError');if(button.disabled)return;
 d.phone=String(v.get('phone')||'');d.date=String(v.get('date')||'');d.slot=String(v.get('slot')||'');
 button.disabled=true;status.textContent='접수 중…';
 try{
  const response=await fetch('/api/callback-reservations',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({id:d.id,name:d.name,birthDate:d.birthDate,...(d.identifierEnabled?{rrn:d.rrn,identifierConsent:d.identifierConsent}:{}),kind:d.kind,phone:d.phone,date:d.date,slot:d.slot,consent:d.consent,sensitiveConsent:d.sensitiveConsent,survey:d.answers})});
  const result=await response.json();if(!response.ok||result.ok!==true||result.id!==d.id)throw Error(result.error||'접수를 확인하지 못했습니다.');
  if(intake===d){d.rrn='';d.phase='done';showIntake();refreshApplicationCount();}
 }catch(error){if(intake===d){status.textContent=error.message||'연결을 확인하고 다시 시도해 주세요.';button.disabled=false;}}
});
function showIntro(){
 introScreen.hidden=false;
 const p=introPages[introKey];
 const photo=p.photo?`<figure><img src="protest-redacted.png?v=7c76ce81" alt="보험사 이름을 모자이크한 보험금 지급 관련 집회"></figure>`:'';
 const buttons=(p.options||[]).map(([target,label],i)=>`<button type="button" class="${i===0?'primary':'secondary'}" data-intro="${target}">${introEscape(label)}</button>`).join('');
 introScreen.innerHTML=`<article class="intro-card">${p.avatar?'<div class="intro-ai-symbol" role="img" aria-label="AI 상담사"><span class="intro-ai-orbit" aria-hidden="true"></span><span class="intro-ai-core" aria-hidden="true">AI</span><span class="intro-ai-spark" aria-hidden="true"></span></div>':''}<h1 tabindex="-1">${introEscape(p.title)}</h1>${photo}${p.body?`<p>${introEscape(p.body)}</p>`:''}${p.umbrella?'<svg class="intro-umbrella" viewBox="0 220 1024 1160" role="img" aria-label="내 보험 점검 우산"><image href="umbrella-check.png?v=48fbd23a" width="1024" height="1536"/></svg>':''}<div class="intro-actions">${buttons}${p.next?`<button type="button" class="primary" data-intro="${p.next}">${introEscape(p.nextLabel||'다음')}</button>`:''}${introHistory.length?'<button type="button" class="intro-back" data-intro="back">이전</button>':''}</div></article>`;
 try{sessionStorage.setItem('consultMeetingIntroNextV2',JSON.stringify({key:introKey,history:introHistory}));}catch{}
}
introScreen.addEventListener('click',e=>{
 const action=e.target.closest('[data-intro]')?.dataset.intro;if(!action)return;
 if(action==='sendSms'){window.location.href='sms:'+introSettings.phone;return;}
 if(['directCall','callbackRequest'].includes(action)){startIntake({directCall:'direct',callbackRequest:'callback'}[action]);return;}

 if(action==='back'){introKey=introHistory.pop()||'greeting';}
 else if(introPages[action]){introHistory.push(introKey);introKey=action;}else return;
 showIntro();introScreen.querySelector('h1')?.focus({preventScroll:true});
});
showIntro();
