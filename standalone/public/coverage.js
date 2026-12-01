let coverageMessageTimer=null,coverageMessageStartedAt=Date.now();
const coverageMessages=['AI가 보험사에 접속하고 있습니다.','잠시만 기다려 주세요.','3분에서 5분 소요됩니다.','롯데손해보험에서 확인 중입니다.'];
let coverageUmbrellaOpen=false,coverageState=null,coverageTimer=null,coverageSubmitting=false,coverageGeneration=0;
const coverageDialog=document.createElement('dialog');coverageDialog.id='coverageConsent';
coverageDialog.innerHTML=`<h2>내 보험 보장분석</h2><p>현재 가입한 보험의 보장분석은 롯데손해보험의 서비스를 이용합니다.</p><p>고객등록 및 보장분석을 위해 이름, 주민등록번호, 연락처를 연결된 업무용 노트북을 통해 롯데손해보험에 전달합니다. 동의하지 않으면 이 보장분석을 진행할 수 없습니다.</p><label class="consent"><input type="checkbox" id="coverageAgree">위 정보 제공에 동의합니다.</label><label class="consent"><input type="checkbox" id="coverageIdentifierAgree">주민등록번호의 고객등록·보장분석 목적 처리에 동의합니다.</label><p>보험사에서 별도로 요청하는 본인인증과 동의는 고객님이 직접 확인해 주세요.</p><p id="coverageConsentError" role="alert"></p><div class="coverage-actions"><button type="button" class="secondary" id="coverageCancel">취소</button><button type="button" class="primary" id="coverageStart">동의하고 내 보험 확인하기</button></div>`;
document.body.append(coverageDialog);
async function coverageApi(path,body){const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000),headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});let data;try{data=await response.json();}catch{throw new Error('연결을 확인하고 다시 시도해 주세요.');}if(!response.ok)throw new Error(data.error||'요청을 확인하지 못했습니다.');return data;}
function coverageResultHtml(result){return `<section class="coverage-result"><h2>내 보험 보장분석 결과</h2><p>롯데손해보험 보장분석</p>${result.summary?`<p class="coverage-summary">${esc(result.summary)}</p>`:''}${result.policies.length?result.policies.map(p=>`<article class="health-entry"><h3>${esc(p.insurer)} · ${esc(p.product)}</h3>${p.premium?`<p>보험료: ${esc(p.premium)}</p>`:''}<div class="comparison-scroll"><table><thead><tr><th>보장</th><th>가입금액</th><th>내용</th></tr></thead><tbody>${p.coverages.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.amount)}</td><td>${esc(c.note)}</td></tr>`).join('')}</tbody></table></div></article>`).join(''):'<p>분석 결과에 표시된 가입 보험이 없습니다.</p>'}</section>`;}
function coverageScreenHtml(){
 const s=coverageState;
 if(s?.state==='completed')return coverageUmbrellaOpen?selfCheckHtml():coverageResultHtml(s.result);
 return `<section class="coverage-wait" aria-busy="true"><span class="coverage-spinner" aria-hidden="true"></span><h2 id="coverageProgress" role="status" aria-live="polite" style="min-height:3em"></h2><div id="coverageCodeBox" ${s?.state==='awaiting_code'?'':'hidden'}><label class="field" for="coverageCode">롯데손해보험에서 받은 안내 화면 오른쪽 위의 6자리 인증번호를 입력해 주세요.<input id="coverageCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="6자리 인증번호"></label><button type="button" class="primary" id="coverageSendCode">인증번호 확인</button><p id="coverageCodeError" role="alert"></p></div><p id="coverageConnection" role="status"></p></section><section class="coverage-survey-invite"><h2>기다리는 동안 설문을 이어가세요</h2><p>보험을 확인하는 동안 상담 설문을 작성하실 수 있습니다.</p><button type="button" class="primary wide" id="continueCoverageForm">설문 이어가기</button></section>`;
}
function updateCoverageProgress(){
 clearTimeout(coverageMessageTimer);
 const el=$('#coverageProgress');if(!el||$('#designScreen').hidden||designStage!==1)return;
 const labels={awaiting_code:'인증번호를 입력해 주세요.',code_queued:'인증번호를 확인하고 있습니다.'};
 const message=labels[coverageState?.state]||coverageMessages[Math.floor((Date.now()-coverageMessageStartedAt)/4000)%coverageMessages.length];
 if(el.textContent!==message)el.textContent=message;
 if(!labels[coverageState?.state])coverageMessageTimer=setTimeout(updateCoverageProgress,1000);
}
function renderCoverage(){if(designStage!==1||$('#designScreen').hidden)return;if(['failed','expired'].includes(coverageState?.state)){continueCoverageForm();renderCoverageNotice();return;}$('#designContent').innerHTML=coverageScreenHtml();$('#designNext').hidden=coverageState?.state!=='completed';$('#designNext').disabled=false;$('#designNext').textContent=coverageUmbrellaOpen?'분석 후 추천 보기':'다음';updateCoverageProgress();}
async function pollCoverage(generation){clearTimeout(coverageTimer);const id=designData.coverageRequestId;if(!id||generation!==coverageGeneration)return;try{const data=await coverageApi('/api/coverage/requests/'+encodeURIComponent(id));if(generation!==coverageGeneration||id!==designData.coverageRequestId)return;const changed=coverageState?.state!==data.state||coverageState?.challengeId!==data.challengeId;coverageState=data;window.dispatchEvent(new Event('coverage-updated'));if(changed)renderCoverage();else updateCoverageProgress();if($('#coverageConnection'))$('#coverageConnection').textContent='';if(['completed','failed','expired'].includes(data.state))return;}catch(error){if(generation!==coverageGeneration)return;if($('#coverageConnection'))$('#coverageConnection').textContent=error.message+' 연결을 다시 확인하고 있습니다.';}coverageTimer=setTimeout(()=>pollCoverage(generation),3000);}
function restoreCoverage(){coverageUmbrellaOpen=false;coverageMessageStartedAt=Date.now();coverageGeneration++;clearTimeout(coverageTimer);coverageState=null;if(designData.coverageRequestId){designStage=1;renderDesign();pollCoverage(coverageGeneration);}}
function beginCoverage(){if(coverageSubmitting)return;if(designData.coverageRequestId&&coverageState&&!['failed','expired'].includes(coverageState.state)){designStage=1;renderDesign();pollCoverage(coverageGeneration);return;}$('#coverageAgree').checked=false;$('#coverageIdentifierAgree').checked=false;$('#coverageConsentError').textContent='';coverageDialog.showModal();}
$('#coverageCancel').onclick=()=>coverageDialog.close();
$('#coverageStart').onclick=async()=>{
 if(coverageSubmitting)return;if(!$('#coverageAgree').checked||!$('#coverageIdentifierAgree').checked){$('#coverageConsentError').textContent='두 가지 동의 항목을 확인해 주세요.';return;}
 coverageSubmitting=true;$('#coverageStart').disabled=true;
 try{if(!await saveDesign())throw new Error($('#designError').textContent||'입력 내용을 먼저 저장해 주세요.');
  if(!designData.coverageRequestId||['failed','expired'].includes(coverageState?.state)){designData.coverageRequestId=crypto.randomUUID();syncDesign();}
  const data=await coverageApi('/api/coverage/requests',{requestId:designData.coverageRequestId,consent:true,identifierConsent:true,consentVersion:'lotte-coverage-v1',identity:{name:get('name').trim(),rrnFront:get('rrnFront'),rrnBack:get('rrnBack')}});
  designData.coverageRequestId=data.requestId;syncDesign();scheduleSave();coverageUmbrellaOpen=false;coverageState=data;coverageMessageStartedAt=Date.now();coverageGeneration++;coverageDialog.close();stopGuideSpeech();designStage=1;renderDesign();updateCoverageProgress();pollCoverage(coverageGeneration);window.dispatchEvent(new Event('coverage-request-started'));
 }catch(error){$('#coverageConsentError').textContent=error.message;}finally{coverageSubmitting=false;$('#coverageStart').disabled=false;}
};
$('#designContent').addEventListener('input',e=>{if(e.target.id==='coverageCode')e.target.value=e.target.value.replace(/[^0-9]/g,'').slice(0,6);});
$('#designContent').addEventListener('click',async e=>{
 if(e.target.closest('#coverageRetry')){beginCoverage();return;}
 const button=e.target.closest('#coverageSendCode');if(!button||button.disabled)return;
 const input=$('#coverageCode'),output=$('#coverageCodeError'),code=input.value;if(!/^\d{6}$/.test(code)){output.textContent='숫자 6자리를 입력해 주세요.';return;}button.disabled=true;output.textContent='';
 try{await coverageApi('/api/coverage/requests/'+designData.coverageRequestId+'/code',{challengeId:coverageState.challengeId,code});input.value='';await pollCoverage(coverageGeneration);}catch(error){input.value='';output.textContent=error.message;button.disabled=false;}
});
window.addEventListener('pagehide',()=>{clearTimeout(coverageMessageTimer);coverageGeneration++;clearTimeout(coverageTimer);const input=$('#coverageCode');if(input)input.value='';});
window.addEventListener('pageshow',event=>{if(event.persisted&&designData.coverageRequestId){coverageGeneration++;pollCoverage(coverageGeneration);}});
