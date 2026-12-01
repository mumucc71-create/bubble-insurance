// Priorities reflect the customer's answers, not verified policy coverage.
function surveyPriorities(answers){
 const a=k=>Array.isArray(answers[k])?answers[k]:answers[k]?[answers[k]]:[];
 const risks=a('surveyRisks'),family=a('surveyFamily'),history=a('surveyHistory'),direction=a('surveyDirection'),accident=a('surveyAccident'),carer=a('surveyCarer');
 const rows=[];
 function add(id,title,signals){const matched=signals.filter(([yes])=>yes).map(([,label])=>label);if(matched.length)rows.push({id,title,score:matched.length,reasons:[...new Set(matched)]});}
 add('family','사망보장·가족 생활비 대비',[[risks.includes('사망 후 가족 생활비'),'사망 후 가족 생활비가 걱정된다고 답하셨습니다.'],[family.some(v=>['미성년 자녀가 있음','배우자 생활비가 걱정됨','부모 부양이 있음','자녀 교육비가 걱정됨','내가 사망하면 가족이 걱정됨'].includes(v)),'가족의 생활비·부양을 선택하셨습니다.'],[direction.includes('사망보장'),'사망보장을 원하셨습니다.']]);
 add('cancer','암 보장 점검',[[risks.includes('암'),'암이 걱정된다고 답하셨습니다.'],[history.includes('암 가족력'),'암 가족력을 선택하셨습니다.']]);
 add('brain','뇌·심장 보장 점검',[[risks.some(v=>['뇌질환','심장질환'].includes(v)),'뇌·심장 질환이 걱정된다고 답하셨습니다.'],[history.some(v=>['뇌질환 가족력','심장질환 가족력'].includes(v)),'뇌·심장 질환 가족력을 선택하셨습니다.']]);
 add('care','간병·치매·장기요양 대비',[[risks.some(v=>['간병','치매'].includes(v)),'간병·치매가 걱정된다고 답하셨습니다.'],[carer.includes('간병할 사람 없음'),'간병할 사람이 없다고 답하셨습니다.'],[history.includes('치매 가족력'),'치매 가족력을 선택하셨습니다.'],[direction.some(v=>['간병','간병비'].includes(v)),'간병비를 원하셨습니다.']]);
 add('income','질병·상해 시 생활비 보완',[[a('surveyIncome').some(v=>['크게 줄어든다','조금 줄어든다'].includes(v)),'아프면 생활비가 줄어든다고 답하셨습니다.'],[risks.includes('아프면 생활비 감소')||family.includes('내가 아프면 가족 수입이 줄어듦'),'치료 중 가족 수입 감소를 걱정하셨습니다.']]);
 add('medical','실손·의료비 점검',[[risks.includes('실손 부족'),'실손 부족이 걱정된다고 답하셨습니다.'],[direction.includes('실손 보완'),'실손 보완을 원하셨습니다.'],[a('surveyExisting').includes('보험 없음'),'현재 보험이 없다고 답하셨습니다.']]);
 add('surgery','수술비·입원비 점검',[[risks.some(v=>['수술비','입원비'].includes(v)),'수술비·입원비가 걱정된다고 답하셨습니다.'],[direction.includes('수술비 중심'),'수술비 중심 설계를 원하셨습니다.']]);
 add('injury','상해·골절 보장 점검',[[risks.includes('상해·골절'),'상해·골절이 걱정된다고 답하셨습니다.'],[accident.some(v=>['위험한 직업','기계·공장','건설·고소작업','직원 사고 우려','골절·상해가 걱정됨'].includes(v)),'일상·업무 중 사고 위험을 선택하셨습니다.'],[direction.includes('상해·골절'),'상해·골절 보장을 원하셨습니다.']]);
 add('driver','운전자 보장 점검',[[risks.includes('교통사고'),'교통사고가 걱정된다고 답하셨습니다.'],[accident.some(v=>['운전을 자주 함','장거리 운전','오토바이'].includes(v)),'운전 관련 위험을 선택하셨습니다.'],[direction.includes('운전자'),'운전자 보장을 원하셨습니다.']]);
 add('diagnosis','진단비 점검',[[direction.includes('진단비 중심'),'진단비 중심 설계를 원하셨습니다.']]);
 add('integrated-treatment','통합치료비 점검',[[direction.some(v=>['통합치료비 중심','암·뇌·심장 통합치료비 중심'].includes(v)),'통합치료비 중심 설계를 원하셨습니다.']]);
 return rows.sort((x,y)=>y.score-x.score);
}
form.insertAdjacentHTML('beforeend','<input type="hidden" name="surveySubmitConsent" value=""><input type="hidden" name="surveyResultShown" value=""><input type="hidden" name="surveyConsentVersion" value=""><input type="hidden" name="surveySubmittedAt" value="">');
surveyPanel.insertAdjacentHTML('beforeend','<div id="surveyResult" hidden></div>');
function showSurveyResult(){
 const rows=surveyPriorities(collect());
 $('#surveyResult').innerHTML=`<h2>상담 설계 방향</h2><p class="hint">선택하신 답변을 기준으로 정리했습니다.</p>${rows.length?rows.map((r,i)=>`<article class="survey-priority"><h3>${i+1}순위 · ${esc(r.title)}</h3><p>${esc(r.reasons[0])}</p></article>`).join(''):'<p>아직 뚜렷하게 선택한 고민이 없습니다. 기존 보험부터 확인하겠습니다.</p>'}<p>희망 월 보험료 · ${esc(get('budget'))}</p><p class="hint">결과 제출하기를 누르면 이름과 설문 답변을 상담 담당자에게 저장·제출하는 데 동의합니다.</p><p id="surveySubmitStatus" role="status"></p>`;
 $('#next').textContent='결과 제출하기';$('#next').disabled=false;
}
const questionRender=renderSurvey;
renderSurvey=function(){questionRender();const result=step===1&&get('surveyResultShown')==='1';surveyPanel.querySelector('.survey-card').hidden=result;$('#surveyResult').hidden=!result;if(result)showSurveyResult();};
const questionNext=$('#next').onclick,questionBack=$('#back').onclick;
$('#next').onclick=async()=>{
 if(step!==1)return questionNext();
 if(get('surveyResultShown')==='1'){
  form.elements.surveySubmitConsent.value='on';
  const button=$('#next');button.disabled=true;$('#surveySubmitStatus').textContent='제출 중…';
  try{
   await saveQueue;clearTimeout(saveTimer);
   form.elements.surveyConsentVersion.value='survey-submit-v1';
   const result=await api('survey-submit',{data:collect(),step:2,removedBenefits:[...removedBenefits]});
   form.elements.surveySubmittedAt.value=result.updatedAt;
   step=2;show();status.textContent='설문 결과 제출 완료';scheduleSave();
  }catch(error){$('#surveySubmitStatus').textContent=error.message;}finally{button.disabled=false;}
  return;
 }
 if(surveyIndex()===10&&get('budget')){form.elements.surveyResultShown.value='1';changeVersion++;renderSurvey();scheduleSave();return;}
 return questionNext();
};
$('#back').onclick=()=>{if(step===1&&get('surveyResultShown')==='1'){form.elements.surveyResultShown.value='';renderSurvey();scheduleSave();}else questionBack();};
surveyPanel.addEventListener('change',e=>{if(e.target.name==='surveySubmitConsent'){$('#next').disabled=!e.target.checked;}else if(surveyQuestions.some(q=>q[0]===e.target.name)){form.elements.surveyConsentVersion.value='';form.elements.surveySubmitConsent.value='';}});
show();
