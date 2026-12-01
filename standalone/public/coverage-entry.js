// Present the same explicit consent once, alongside identity, without a second dialog.
const inlineCoverageConsent=document.createElement('div');
inlineCoverageConsent.className='inline-coverage-consent';
inlineCoverageConsent.hidden=true;
document.querySelectorAll('#panels>section')[0].append(inlineCoverageConsent);
for(const node of [...coverageDialog.children]){
 if(node.matches('label,#coverageConsentError'))inlineCoverageConsent.append(node);
}
inlineCoverageConsent.insertAdjacentHTML('afterbegin','<p>내 보험 확인을 위해 이름·주민등록번호·연락처를 롯데손해보험에 제공하여 고객등록 및 보장분석에 사용합니다. 동의하지 않으면 조회할 수 없습니다.</p>');
const originalBeginCoverage=beginCoverage;
beginCoverage=function(){
 if(designData.coverageRequestId&&coverageState&&!['failed','expired'].includes(coverageState.state))return originalBeginCoverage();
 window.directCoverageEntry=true;window.coverageEntryPending=false;
 $('#coverageAgree').checked=false;$('#coverageIdentifierAgree').checked=false;
 $('#coverageConsentError').textContent='';
 $('#designScreen').hidden=true;startConsultation();step=0;show();
};
// Reuse the existing questionnaire while the original coverage request polls.
window.directCoverageEntry=false;
window.coverageEntryPending=false;
let coverageFormStep=1;
const coverageEntryShow=show;
show=function(){
 if(window.directCoverageEntry&&!$('#consultMain').hidden)step=0;
 coverageEntryShow();
 inlineCoverageConsent.hidden=!(window.directCoverageEntry&&step===0);
 if(window.directCoverageEntry&&step===0)$('#next').textContent='본인 보험 확인';
 if(step>=1&&step<=3)coverageFormStep=step;
};
const priorRegisterAndContinue=registerAndContinue;
registerAndContinue=async function(){
 if(!window.directCoverageEntry)return priorRegisterAndContinue();
 if(!$('#coverageAgree').checked||!$('#coverageIdentifierAgree').checked){$('#coverageConsentError').textContent='두 가지 동의 항목을 확인해 주세요.';return;}
 const button=$('#next');button.disabled=true;
 try{
  if(!await registerProfile())return;
  window.coverageEntryPending=true;
  // Keep identity visible under consent; skip the duplicate design/lookup page.
  $('#designScreen').hidden=true;$('#consultMain').hidden=false;step=0;show();initDesign();renderCoverageNotice();
  // Registration may reset the form: preserve the two consents checked for this click.
  $('#coverageAgree').checked=true;$('#coverageIdentifierAgree').checked=true;
  await $('#coverageStart').onclick();
 }finally{button.disabled=false;}
};
$('#coverageCancel').addEventListener('click',()=>{
 if(!window.coverageEntryPending)return;
 window.coverageEntryPending=false;window.directCoverageEntry=true;startConsultation();step=0;show();
});
const coverageNotice=document.createElement('section');coverageNotice.className='coverage-form-notice';coverageNotice.hidden=true;
$('#consultMain').before(coverageNotice);
function renderCoverageNotice(){
 const state=coverageState?.state;
 coverageNotice.hidden=window.directCoverageEntry||window.coverageEntryPending||!designData.coverageRequestId||!state;
 if(coverageNotice.hidden)return;
 const text=state==='completed'?'보험 확인이 끝났습니다.':state==='awaiting_code'?'보험사 본인인증 번호를 입력해 주세요.':['failed','expired'].includes(state)?'내 보험을 다시 확인할 수 있습니다.':'보험을 확인하고 있습니다. 기다리는 동안 설문을 이어가세요.';
 const label=state==='completed'?'내 보험 결과 보기':state==='awaiting_code'?'인증번호 입력하기':['failed','expired'].includes(state)?'다시 요청하기':'진행 상황 보기';
 coverageNotice.innerHTML=`<span role="status">${text}</span><button type="button" class="secondary" id="openCoverageStatus">${label}</button>`;
}
function continueCoverageForm(){
 // Reopen the existing questions, preserving answers rather than showing an old result.
 if(get('surveyResultShown')==='1'){
  form.elements.surveyResultShown.value='';form.elements.surveyPosition.value='0';
  changeVersion++;scheduleSave();
 }
 coverageFormStep=1;$('#designScreen').hidden=true;startConsultation();step=1;show();
}
coverageNotice.addEventListener('click',async()=>{
 if(['failed','expired'].includes(coverageState?.state)){beginCoverage();return;}
 if(!await saveDesign())return;
 $('#consultMain').hidden=true;$('#welcome').hidden=true;$('#designScreen').hidden=false;designStage=1;coverageUmbrellaOpen=false;renderDesign();
 
});
$('#designContent').addEventListener('click',e=>{if(e.target.closest('#continueCoverageForm'))continueCoverageForm();});
window.addEventListener('coverage-updated',renderCoverageNotice);
window.addEventListener('coverage-request-started',()=>{
 window.coverageEntryPending=false;window.directCoverageEntry=false;
 coverageFormStep=1;continueCoverageForm();renderCoverageNotice();
});

// After the health review, present a result-opening screen, not the design guide.
const coverageCompletion=document.createElement('section');
coverageCompletion.className='intro-screen';coverageCompletion.hidden=true;
$('#designScreen').before(coverageCompletion);
function renderCoverageCompletion(){
 const done=coverageState?.state==='completed';
 const stopped=['failed','expired'].includes(coverageState?.state);
 const title=done?'고객님의 보험 검색이 완료되었습니다.':stopped?'보험 조회를 다시 진행해 주세요.':designData.coverageRequestId?'고객님의 보험을 확인하고 있습니다.':'아직 보험 조회를 시작하지 않았습니다.';
 coverageCompletion.innerHTML=`<article class="intro-card"><h1>${title}</h1>${done?'':`<p>${stopped?'조회가 완료되지 않았습니다.':designData.coverageRequestId?'조회가 완료되면 열기 버튼이 활성화됩니다.':'보험 조회를 먼저 진행해 주세요.'}</p>`}<div class="intro-actions"><button type="button" class="primary" data-coverage-open ${done?'':'disabled'}>열기</button>${stopped||!designData.coverageRequestId?'<button type="button" class="secondary" data-coverage-retry>보험 조회하기</button>':''}<button type="button" class="intro-back" data-coverage-review>고지사항 다시 보기</button></div></article>`;
}
function showCoverageCompletion(){
 $('#consultMain').hidden=true;$('#welcome').hidden=true;$('#designScreen').hidden=true;
 coverageNotice.hidden=true;coverageCompletion.hidden=false;
 if(!designData.coverageRequestId){initDesign();$('#designScreen').hidden=true;}
 renderCoverageCompletion();
 if(designData.coverageRequestId)pollCoverage(coverageGeneration);
}
coverageCompletion.addEventListener('click',e=>{
 if(e.target.closest('[data-coverage-open]')&&coverageState?.state==='completed'){
  coverageCompletion.hidden=true;$('#designScreen').hidden=false;designStage=1;coverageUmbrellaOpen=false;renderDesign();
 }else if(e.target.closest('[data-coverage-retry]')){
  coverageCompletion.hidden=true;beginCoverage();
 }else if(e.target.closest('[data-coverage-review]')){
  coverageCompletion.hidden=true;startConsultation();step=4;show();
 }
});
window.addEventListener('coverage-updated',()=>{if(!coverageCompletion.hidden){coverageNotice.hidden=true;renderCoverageCompletion();}});
const startBeforeCompletion=startConsultation;
startConsultation=function(){coverageCompletion.hidden=true;startBeforeCompletion();};
