const introSettings={phone:'010-8987-2402',photoUrl:'https://sateconomy.co.kr/news/data/20230703/p1065585622499802_432_thum.jpg',photoCaption:'2023년 7월 3일, 보험금 지급 관련 집회. 보험사명 모자이크 처리. 사진: 토요경제 김자혜 기자.'};
const introPages={
 greeting:{title:'안녕하세요.',body:'CJ온스타일 AI 상담사입니다.\n고객님, 바쁘실 테니 짧게 안내드리겠습니다.',avatar:true,next:'protest'},
 permission:{title:'지난번 안내를 기억하시나요?',body:'얼마 전 CJ에서 보험 혜택 안내를 위해 전화드린 것 기억나시나요?',options:[['benefit','네, 기억나요'],['benefit','잘 기억나지 않아요']]},
 benefit:{title:'고객님께 도움이 되는 상담을 위해',body:'오늘 바로 보험 가입을 결정해 달라는 말씀을 드리려는 것은 아닙니다.\n고객님께 도움이 되는 컨설팅을 안내드리겠습니다.',next:'protest'},
 broadcast:{title:'흥국화재 10억 통장 방송을\n보고 신청하셨군요.',body:'이 상품에 관심을 가지신 이유가 있으실까요?',options:[['broadcastReason','보장 내용이 궁금해요'],['broadcastReason','보험료가 궁금해요'],['broadcastReason','기존 보험과 비교하고 싶어요'],['broadcastReason','설명을 듣고 싶어요']]},
 broadcastReason:{title:'그렇군요, 고객님.',body:'기존에 가입 중인 보험도 있으실 테고, 방송에서 보신 상품이 고객님께 맞는지 판단하기 어려우실 수 있잖아요.\n고객님 눈으로 직접 보시고 판단하실 수 있도록 도와드리겠습니다.',next:'protest'},
 protest:{title:'이런 모습을 보신 적 있으세요?',body:'보험료를 내고도 보험금 지급 문제로 보험사 앞에서 시위하는 모습을 뉴스에서 보신 적 있으세요?',photo:true,next:'purpose'},
 purpose:{title:'보험을 눈으로 볼 수 있게 해드립니다',body:'CJ 전문 상담사는 고객님께서 이런 어려움을 겪지 않도록, 컨설팅을 통해 보험을 눈으로 보고 판단하실 수 있게 도와드리는 일을 하고 있습니다.',next:'decision'},
 decision:{title:'어떻게 상담을\n이어가시겠어요?',body:'',options:[['avoidTrouble','AI 상담사와 계속 상담하기'],['directCall','바로 전화'],['callbackRequest','전화 예약하기']],proposal:true},
 proposal:{title:'제안서만 먼저 받고 싶으시군요.',body:'고객님의 상황을 모르는 상태에서는 맞춤 설계를 해드리기 어렵습니다.\n직접 뵙고 설명을 들으시면서, 필요한 보장을 고객님이 이해하고 선택하실 수 있도록 도와드리겠습니다.\n계약 여부는 설명을 들으신 뒤 결정하시면 됩니다.',options:[['avoidTrouble','AI 상담사와 계속 상담하기'],['directCall','바로 전화'],['callbackRequest','전화 예약하기']]},
 avoidTrouble:{title:'어떻게 해야 이런 일을 안 당할까요?',body:'',photo:true,next:'oldNewPolicy'},
 oldNewPolicy:{title:'옛날 보험과 지금 보험의 차이',body:'과거 일부 보험에는 보험금 지급 조건이 모호하거나 해석에 따라 보험금을 받기 어려운 약관 문구가 있었습니다.\n\n금융감독원은 소비자에게 불리하거나 이해하기 어려운 약관을 지속적으로 개선해 왔습니다.\n\n하지만 오래전에 가입한 보험에는 개선 전 약관이 남아 있을 수 있습니다. 가입 시기와 상품에 따라 적용 기준이 다르므로, 내 보험의 실제 보장 조건을 확인하는 것이 중요합니다.\n\n오래된 보험이라고 모두 나쁜 것은 아닙니다.\n\n고객님의 보험은 안전한지 직접 확인하실 수 있도록 도와드립니다.',options:[['noPurchase','AI 상담사와 계속 상담하기'],['directCall','바로 전화'],['callbackRequest','전화 예약하기']]},
 noPurchase:{title:'보험 가입을 꼭 해야 하나요?',body:'아니요. 기본적으로 상담을 진행합니다. 보험 가입 여부는 고객님께서 결정하시면 됩니다.',next:'selfDesign'},
 selfDesign:{title:'보험을 눈으로 직접 보게 되신다면',body:'고객님께서 직접 보험을 설계할 수 있게 됩니다.',options:[['proposalLearning','AI 상담사와 계속 상담하기'],['directCall','바로 전화'],['callbackRequest','전화 예약하기']]},
 proposalLearning:{title:'제안서를 미리 받을 수 있나요?',body:'아니요. 이제는 설계를 의뢰할 때마다 다른 사람의 판단에만 의존하지 않으셔도 됩니다.\n\n잘된 설계와 부족한 설계를 고객님께서 한눈에 구분하실 수 있도록 도와드립니다.',next:'visualDesign'},
 visualDesign:{title:'보험을 눈으로 확인한다는 건',body:'보험을 직접 설계할 수 있다는 것.',next:'trustedDesign'},
 trustedDesign:{title:'아직도 가족이나 지인이라는 이유만으로 보험을 선택하시나요?',body:'가까운 사람의 추천이라도 큰돈이 들어가는 보험인 만큼, 고객님께 필요한 보장인지 직접 확인해 보세요.',next:'lastingDesign'},
 lastingDesign:{title:'어떤 설계사가 찾아와도 쉽게 흔들리지 않을 만큼 탄탄한 보험을 구경하고 싶으신가요?',body:'고객님께 필요한 보장과 보험료를 직접 비교하고 판단해 보세요.',options:[['checklist','AI 상담사와 계속 상담하기'],['directCall','바로 전화'],['callbackRequest','전화 예약하기']]},
 checklist:{title:'이제 네 가지를 확인해 보세요.',body:'',checklist:true,next:'join',nextLabel:'내 보험 확인하기'},
 cancerBasic:{title:'기존 암진단비',body:'최초 진단 때 한 번 지급하는 암진단비는, 이후 치료가 이어져도 같은 담보에서 다시 지급되지 않습니다.',next:'cancerRepeat'},
 cancerRepeat:{title:'여러 번 받는 암진단비',body:'재발·전이 등 약관에서 정한 조건에 따라 다시 받을 수 있는 암진단비도 있습니다.\n지급 간격과 횟수를 함께 확인합니다.',next:'cancerTreatment'},
 cancerTreatment:{title:'통합 암치료비',body:'수술·방사선·약물치료 등 치료별 보장을 함께 확인합니다.\n대상 치료와 지급 횟수는 상품마다 다릅니다.',next:'vascularScope'},
 vascularScope:{title:'뇌·심장, 보장 범위를 넓게',body:'뇌출혈보다 뇌혈관질환, 급성심근경색보다 허혈성심장질환 보장이 더 넓습니다.\n순환계질환 담보도 살펴보되, 실제 포함되는 질환을 확인합니다.',next:'circulatoryTreatment'},
 circulatoryTreatment:{title:'순환계 통합치료비',body:'수술·중환자실·혈전용해·혈전제거 등 치료 과정의 보장을 확인합니다.\n담보마다 대상 질환과 지급 조건은 다릅니다.',next:'join'},
 callbackRequest:{title:'전화 예약하기',body:'편하신 날짜와 시간대를 선택해 주세요. 접수 후 담당자가 연락드립니다.',callbackRequest:true},
 meeting:{title:'편하신 날짜로\n약속을 잡아볼까요?',body:'아래 전화 버튼을 눌러 이번 주 또는 다음 주 중 편한 요일과 시간을 말씀해 주세요.',meeting:true}
};
let introKey='greeting',introHistory=[];
try{const saved=JSON.parse(sessionStorage.getItem('consultMeetingIntroNextV2')||'null');if(saved?.key==='judgment')saved.key='decision';if(saved&&introPages[saved.key]){introKey=saved.key;introHistory=(saved.history||[]).filter(k=>introPages[k]);}}catch{}
const introScreen=document.createElement('section');introScreen.id='introScreen';introScreen.className='intro-screen';introScreen.setAttribute('aria-label','CJ온스타일 AI 상담사 소개');$('#welcome').before(introScreen);
const originalStartConsultation=startConsultation;
startConsultation=function(){introScreen.hidden=true;originalStartConsultation();};

function callbackFormHtml(){
 const now=new Date(Date.now()+9*3600000),today=now.toISOString().slice(0,10),last=new Date(+now+90*86400000).toISOString().slice(0,10);
 const slots=['09:00~11:00','11:00~13:00','13:00~15:00','15:00~17:00','17:00~19:00'];
 return `<form id="callbackForm" style="display:grid;gap:12px;text-align:left;width:100%"><label class="field">이름<input name="name" required maxlength="60" autocomplete="name" placeholder="이름"></label><label class="field">연락처<input name="phone" type="tel" required maxlength="13" autocomplete="tel" placeholder="010-0000-0000"></label><label class="field">희망 날짜<input name="date" type="date" min="${today}" max="${last}" required></label><label class="field">희망 시간대<select name="slot" required><option value="">시간대를 선택해 주세요</option>${slots.map(s=>`<option value="${s}">${s}</option>`).join('')}</select></label><label style="display:flex;align-items:flex-start;gap:8px;font-size:0.9rem"><input name="consent" type="checkbox" required style="width:auto;flex:none;margin-top:4px"><span>전화 상담 요청을 위해 이름, 연락처, 희망 일시를 담당자에게 제공하는 데 동의합니다. 예약 처리 목적으로 사용됩니다. 동의하지 않으면 예약 요청은 접수되지 않습니다.</span></label><button class="primary" type="submit">전화 예약 접수하기</button><p id="callbackStatus" role="status" aria-live="polite"></p></form>`;
}
introScreen.addEventListener('submit',async e=>{
 if(e.target.id!=='callbackForm')return;
 e.preventDefault();const f=e.target,button=f.querySelector('button[type="submit"]'),status=f.querySelector('#callbackStatus');
 if(button.disabled)return;
 const v=new FormData(f);const signature=JSON.stringify([v.get('name'),v.get('phone'),v.get('date'),v.get('slot')]);
 if(f.dataset.signature!==signature){f.dataset.signature=signature;f.dataset.requestId=crypto.randomUUID();}
 const id=f.dataset.requestId;
 button.disabled=true;status.textContent='예약 접수 중…';
 try{
  const response=await fetch('/api/callback-reservations',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({id,name:v.get('name'),phone:v.get('phone'),date:v.get('date'),slot:v.get('slot'),consent:v.get('consent')==='on'})});
  const result=await response.json();
  if(!response.ok||result.ok!==true||result.id!==id)throw Error(result.error||'예약 접수를 확인하지 못했습니다.');
  f.replaceChildren();const msg=document.createElement('p');msg.setAttribute('role','status');msg.textContent='전화 예약 요청이 접수되었습니다. 담당자가 연락드릴 예정입니다.';f.append(msg);
 }catch(error){status.textContent=error.message||'연결을 확인하고 다시 시도해 주세요.';button.disabled=false;}
});
function showIntro(){
 $('#welcome').hidden=true;$('#consultMain').hidden=true;$('#designScreen').hidden=true;introScreen.hidden=false;
 const p=introPages[introKey];
 const photo=p.photo?`<figure><img src="protest-redacted.png?v=7c76ce81" alt="보험사 이름을 모자이크한 보험금 지급 관련 집회"></figure>`:'';
 const checklist=p.checklist?`<ul class="intro-checklist">${[['비갱신형인가요?','보험료를 내는 기간도 함께 확인하세요.'],['암 진단비에만 치중되어 있나요?','치료비 보장도 함께 확인하세요.'],['암 진단비는 100세 만기인가요?','현재 보장과 만기를 확인하세요.'],['치료비가 통합 치료비로 준비되어 있나요?','포함된 치료와 보장 기간을 확인하세요.']].map(([title,body])=>`<li><span aria-hidden="true">☐</span><div><strong>${esc(title)}</strong><p>${esc(body)}</p></div></li>`).join('')}</ul><p class="intro-checklist-prompt">내 보험은 어떻게 되어 있을까요?</p>`:'';
 const buttons=(p.options||[]).map(([target,label],i)=>target==="directCall"?`<a class="secondary" href="tel:${introSettings.phone}">${esc(label)}</a>`:`<button type="button" class="${i===0?'primary':'secondary'}" data-intro="${target}">${esc(label)}</button>`).join('');
 introScreen.innerHTML=`<article class="intro-card">${p.avatar?'<div class="intro-ai-symbol" role="img" aria-label="AI 상담사"><span class="intro-ai-orbit" aria-hidden="true"></span><span class="intro-ai-core" aria-hidden="true">AI</span><span class="intro-ai-spark" aria-hidden="true"></span></div>':''}<h1 tabindex="-1">${esc(p.title)}</h1>${photo}${p.body?`<p>${esc(p.body)}</p>`:''}${checklist}${p.umbrella?'<svg class="intro-umbrella" viewBox="0 220 1024 1160" role="img" aria-label="내 보험 점검 우산"><image href="umbrella-check.png?v=48fbd23a" width="1024" height="1536"/></svg>':''}<div class="intro-actions">${buttons}${p.next?`<button type="button" class="primary" data-intro="${p.next}">${esc(p.nextLabel||'다음')}</button>`:''}${p.meeting?`<a class="primary" href="tel:${introSettings.phone}">CJ 전문 상담사에게 전화하기</a>`:''}${p.callbackRequest?callbackFormHtml():''}${introHistory.length?'<button type="button" class="intro-back" data-intro="back">이전</button>':''}</div></article>`;
 try{sessionStorage.setItem('consultMeetingIntroNextV2',JSON.stringify({key:introKey,history:introHistory}));}catch{}
}
introScreen.addEventListener('click',e=>{
 const action=e.target.closest('[data-intro]')?.dataset.intro;if(!action)return;
 if(action==='join'){window.directCoverageEntry=true;startConsultation();step=0;show();form.elements.name.focus();return;}
 if(action==='back'){introKey=introHistory.pop()||'greeting';}
 else if(introPages[action]){introHistory.push(introKey);introKey=action;}else return;
 showIntro();introScreen.querySelector('h1')?.focus({preventScroll:true});
});
showIntro();
