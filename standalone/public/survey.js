const surveyQuestions=[
 ['surveyTarget','상담 대상 유형을 선택해 주세요.',['개인','사업자','개인 + 사업자'],false],
 ['surveyPeople','가장 걱정되는 대상을 모두 선택해 주세요.',['나 자신','배우자','자녀','부모','회사','직원','가족 전체','특별히 없음'],true],
 ['surveyRisks','개인적으로 가장 걱정되는 위험을 모두 선택해 주세요.',['사망 후 가족 생활비','암','뇌질환','심장질환','치매','간병','실손 부족','수술비','입원비','아프면 생활비 감소','교통사고','상해·골절','특별히 없음'],true],
 ['surveyFamily','가족 책임과 관련해 해당되는 것을 모두 선택해 주세요.',['미성년 자녀가 있음','배우자 생활비가 걱정됨','부모 부양이 있음','자녀 교육비가 걱정됨','내가 사망하면 가족이 걱정됨','내가 아프면 가족 수입이 줄어듦','해당 없음'],true],
 ['surveyCarer','내가 장기간 아프거나 간병이 필요하면 누가 돌봐줄 수 있나요?',['배우자','자녀','부모','형제자매','전문 간병인','간병할 사람 없음','잘 모름'],true],
 ['surveyIncome','아프거나 다쳐서 3~6개월 일을 못 하면 생활비가 줄어드나요?',['크게 줄어든다','조금 줄어든다','영향 거의 없음','잘 모름'],false],
 ['surveyHistory','보험 상담에 참고할 가족력을 모두 선택해 주세요.',['암 가족력','뇌질환 가족력','심장질환 가족력','치매 가족력','당뇨 가족력','정신질환 가족력','특별히 없음','잘 모름'],true],
 ['surveyAccident','사고나 상해 위험과 관련해 해당되는 것을 모두 선택해 주세요.',['운전을 자주 함','장거리 운전','오토바이','위험한 직업','기계·공장','건설·고소작업','직원 사고 우려','골절·상해가 걱정됨','특별히 없음'],true],
 ['surveyExisting','현재 준비되어 있는 보험을 모두 선택해 주세요.',['실손','암보험','뇌·심장','수술비','입원비','운전자','상해','간병·치매','사망보장','보험 없음','잘 모름'],true],
 ['surveyDirection','보험 설계에서 선호하는 방향을 모두 선택해 주세요.',['저렴한 기본형','진단비 중심','통합치료비 중심','수술비 중심','간병','실손 보완','사망보장','운전자','상해·골절','종합 보장형','잘 모름'],true],
 ['budget','월 보험료는 어느 정도가 편하신가요?',['3만원 이하','5만원 이하','10만원 이하','15만원 이하','20만원 이하','30만원 이상','제한 없음','아직 모름'],false]
];
const surveyPanel=document.querySelectorAll('#panels>section')[1];
// Retain previous answers for existing records without displaying the old questionnaire.
const previousSurvey=document.createElement('div');previousSurvey.hidden=true;
while(surveyPanel.firstChild)previousSurvey.append(surveyPanel.firstChild);
surveyPanel.append(previousSurvey);
document.querySelector('[data-group="budget"]')?.remove();
surveyPanel.insertAdjacentHTML('beforeend','<input type="hidden" name="surveyPosition" value="0"><div class="survey-card"><h2>보험 분석 상담</h2><div id="surveyCounter"></div><div class="track"><div id="surveyProgress"></div></div>'+surveyQuestions.map(([key,title,options,multi],i)=>`<div data-survey-page="${i}" hidden>${choice(key,title,options,multi)}</div>`).join('')+'</div>');
function surveyIndex(){return Math.max(0,Math.min(10,Number(get('surveyPosition'))||0));}
function renderSurvey(){
 if(step!==1){$('#next').disabled=false;return;}
 const index=surveyIndex();surveyPanel.querySelectorAll('[data-survey-page]').forEach(el=>el.hidden=Number(el.dataset.surveyPage)!==index);
 $('#surveyCounter').textContent=`${index+1} / 11`;$('#surveyProgress').style.width=`${(index+1)/11*100}%`;
 $('#next').textContent=index===10?'결과 보기':'다음';$('#next').disabled=!get(surveyQuestions[index][0]);$('#back').hidden=false;
}
const originalShow=show;show=function(){originalShow();renderSurvey();};
const originalNext=$('#next').onclick,originalBack=$('#back').onclick;
$('#next').onclick=async()=>{
 if(step!==1)return originalNext();
 if(!get(surveyQuestions[surveyIndex()][0]))return;
 if(surveyIndex()<10){form.elements.surveyPosition.value=surveyIndex()+1;changeVersion++;renderSurvey();scheduleSave();}
 else{step=2;show();scheduleSave();}
 
};
$('#back').onclick=()=>{if(step===1&&surveyIndex()>0){form.elements.surveyPosition.value=surveyIndex()-1;changeVersion++;renderSurvey();scheduleSave();}else originalBack();};
const surveyExclusive=new Set(['특별히 없음','해당 없음','잘 모름','보험 없음','간병할 사람 없음']);
surveyPanel.addEventListener('change',e=>{
 const question=surveyQuestions.find(q=>q[0]===e.target.name);if(!question)return;
 if(question[3]&&e.target.checked){surveyPanel.querySelectorAll(`input[name="${question[0]}"]`).forEach(input=>{if(input!==e.target&&(surveyExclusive.has(e.target.value)||surveyExclusive.has(input.value)))input.checked=false;});}
 renderSurvey();
});
const previousSummary=summary;summary=function(){previousSummary();$('#summary').insertAdjacentHTML('afterbegin',`<details class="survey-summary"><summary>보험 성향 답변</summary><dl>${surveyQuestions.map(([key,title])=>`<dt>${esc(title)}</dt><dd>${esc(all(key).join(', ')||'미입력')}</dd>`).join('')}</dl></details>`);};
show();
