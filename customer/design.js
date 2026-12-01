form.insertAdjacentHTML('beforeend','<input type="hidden" name="designState" value=""><input type="hidden" name="designEntered" value="">');
let designStage=0,designData={quotes:[],selected:'',fingerprint:''};
const designStages=['보험 설명','내 보험 체크','보장 추천','보험사 비교·선택','모바일 청약서'];
const quoteFields=[['company','보험사'],['product','상품명'],['premium','월 보험료 (원)'],['coverage','보장·가입금액'],['term','납입기간·만기·갱신 여부'],['limits','면책·감액·제외사항']];
function designFingerprint(){return JSON.stringify([get('existingStatus'),get('existingPolicies'),all('benefits'),get('budget'),get('strategy')]);}
function initDesign(){try{designData=JSON.parse(get('designState'))||{};}catch{designData={};}if(!Array.isArray(designData.quotes))designData.quotes=[];if(designData.fingerprint!==designFingerprint()){designData.selected='';designData.fingerprint=designFingerprint();}designStage=0;renderDesign();restoreCoverage();}
function syncDesign(){form.elements.designState.value=JSON.stringify(designData);}
function rowsHtml(rows){return '<dl>'+rows.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v||'확인 필요')}</dd>`).join('')+'</dl>';}
function parsePremium(value){const text=String(value||'').trim();if(!/^\d[\d,]*(?:\.\d+)?\s*원?$/.test(text))return null;const n=Number(text.replace(/[,원\s]/g,''));return Number.isFinite(n)&&n>=0?n:null;}
function guideIcon(kind){const paths={
 treatment:'<rect x="20" y="12" width="56" height="72" rx="16"/><path d="M48 29v26M35 42h26M34 69h28"/><circle cx="75" cy="73" r="16"/><path d="m68 73 5 5 9-10"/>',
 heart:'<path d="M48 79S13 59 13 35c0-20 25-26 35-8 10-18 35-12 35 8 0 24-35 44-35 44Z"/><path d="M20 48h17l6-13 10 26 7-13h16"/>',
 surgery:'<rect x="15" y="24" width="66" height="55" rx="12"/><path d="M33 24v-8h30v8M48 38v27M35 51h26"/>',
 care:'<circle cx="48" cy="28" r="13"/><path d="M27 60c0-21 42-21 42 0M13 54v17l18 14h34l18-14V54M13 62l18 9h34l18-9"/>',
 budget:'<ellipse cx="48" cy="25" rx="27" ry="11"/><path d="M21 25v20c0 15 54 15 54 0V25M21 45v20c0 15 54 15 54 0V45"/>'};return `<svg viewBox="0 0 96 96" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${paths[kind]}</svg>`;}
function legacyInsuranceGuideHtml(){const cards=[
['treatment','암 치료비','진단비는 생활비, 치료비는 따로', '치료가 길어지면 받은 진단비보다 치료비가 훨씬 많이 들 수 있습니다. 그래서 반복해서 받을 수 있는 암 치료비를 함께 준비합니다.'],
['heart','뇌·심장을 포함한 순환계 치료비','뇌·심장부터 몸 곳곳의 혈관까지', '뇌혈관질환과 심장질환, 그 밖의 혈관 질환까지 함께 살펴 순환계 치료비로 준비합니다. 보장되는 질환과 치료의 범위는 가입한 상품의 약관에 따라 달라집니다.'],
['surgery','수술비','실손만으로 부족할 수 있는 수술비', '3세대 이후 실손은 자기부담금이 있어, 큰 수술을 받으면 실손보험금을 받고도 부족할 수 있습니다. 수술비 보장은 암·뇌·심장 질환 외에도 평소 다른 질병이나 사고로 수술을 받을 때 유용합니다.'],
['care','간병','간병하는 사람과 받는 사람 모두에게 고통', '치료 기간이 길어질수록 간병인의 필요성이 커지고, 비싼 간병비는 인건비가 오를수록 더 큰 부담이 됩니다. 그래서 간병인을 직접 보내주는 간병인 지원형으로 준비하면 인건비 상승에 따른 부담을 줄이는 데 유리할 수 있습니다.']
];return `<section class="visual-guide"><h2>설계하기 전 필독</h2><div class="guide-audio" role="group" aria-label="필독 음성 안내"><button type="button" class="secondary" id="listenGuide">음성으로 듣기</button><button type="button" class="secondary" id="stopGuide" hidden>정지</button><span id="guideAudioStatus" role="status"></span></div><div class="budget-picture">${guideIcon('budget')}<p><strong>진단비는 보험료를<br>비싸게 만드는 주범입니다.</strong></p></div><div class="guide-card-grid guide-reasons">${cards.map(([icon,title,caption,reason])=>`<article class="picture-card reason-card"><div class="guide-picture">${guideIcon(icon)}</div><h3>${title}</h3><p class="reason-caption">${caption}</p><div class="reason-body"><p>${reason}</p></div></article>`).join('')}</div>${treatmentOverviewHtml()}</section>`;}
function treatmentOverviewHtml(){return `<section class="treatment-overview" data-guide-audio="exclude" aria-labelledby="treatmentOverviewTitle">
<h3 id="treatmentOverviewTitle">암·뇌·심장 치료 보장 한눈에 보기</h3>
<p class="treatment-lead">어떤 치료에 대비해야 하는지, 세 가지 항목으로 확인하세요.</p>
<table class="treatment-table"><colgroup><col class="treatment-number"><col><col></colgroup>
<thead><tr><th scope="col">항목</th><th scope="col">암</th><th scope="col">뇌혈관·심장</th></tr></thead>
<tbody>
<tr><th scope="row">1</th><td><strong>수술</strong><span>암 수술비</span></td><td><strong>수술</strong><span>뇌·심장 수술비</span></td></tr>
<tr><th scope="row">2</th><td><strong>약물 치료</strong><span>항암약물 치료비</span></td><td><strong>혈전용해·혈전제거</strong><span>약물로 혈전을 녹이거나<br>시술로 혈전을 제거</span></td></tr>
<tr><th scope="row">3</th><td><strong>방사선 치료</strong><span>항암방사선 치료비</span></td><td><strong>중환자실 치료</strong><span>중환자실 치료비</span></td></tr>
</tbody></table>
<p class="treatment-note">번호는 보장 항목 구분입니다. 실제 치료는 상태에 따라 선택하거나 병행하며, 반드시 이 순서로 진행하지는 않습니다.</p>
<div class="integrated-treatment"><h4>통합치료비로 함께 준비하기</h4><p>여러 치료 항목을 묶어 보장하는 방식입니다. 암 또는 뇌·심장·순환계 통합치료비를 살펴볼 때, 위 항목이 각각 포함되는지 확인하세요.</p><p class="treatment-note">상품마다 보장 질환·치료, 지급 금액·횟수·기간, 병원 조건이 다릅니다. 혈전제거술이 수술비와 별도 항목인지도 확인하세요.</p></div>
</section>`;}
const selfCheckRows=[
{id:'enoughCancer',title:'암 치료비',question:'암 치료비는 충분한가요?'},
{id:'enoughBrainHeart',title:'뇌·심장 보장 범위',question:'뇌·심장 보장 범위는 충분히 넓은가요?'},
{id:'enoughSurgery',title:'수술비',question:'수술비는 충분한가요?'},
{id:'enoughCare',title:'간병',question:'간병 보장은 충분한가요?'}
].map(row=>({...row,fields:[['choice','선택',['예','아니오']]]}));
function selfCheckComplete(row,answer){return row.fields.every(([key,,options])=>options.includes(answer?.[key]));}
function selfCheckHtml(){const checks=designData.selfCheck||{};return `<section class="self-check"><h2>내 보험 체크</h2>${selfCheckRows.map((r,i)=>{const a=checks[r.id]||{};return `<fieldset class="health-entry"><legend>${i+1}. ${esc(r.question)}</legend><div class="coverage-answers">${r.fields[0][2].map(v=>`<label class="choice"><input type="radio" name="${r.id}" data-self-check="${r.id}" data-check-field="choice" value="${v}" ${a.choice===v?'checked':''}>${v}</label>`).join('')}</div></fieldset>`;}).join('')}<div id="selfCheckResult" aria-live="polite">${selfCheckResultHtml()}</div></section>`;}
function selfCheckResultHtml(){const checks=designData.selfCheck||{};const filled=selfCheckRows.filter(r=>selfCheckComplete(r,checks[r.id]));return `<h3>내가 체크한 결과</h3><p>${filled.length} / 4개 선택</p><ol>${selfCheckRows.map(r=>{const value=checks[r.id]?.choice;const state=value==='예'?'충분함':value==='아니오'?'보완 필요':'선택 전';return `<li><strong>${esc(r.title)}</strong> · ${state}</li>`;}).join('')}</ol>`;}
function analysisHtml(){return coverageScreenHtml();}
function recommendationHtml(){return `${selfCheckResultHtml()}${rowsHtml([['예산',get('budget')],['기존 계약',get('strategy')]])}<p class="compact-notice">보험사 추천은 기존 보장과 실제 견적 비교 후 확정합니다.</p>`;}
function comparisonHtml(){const quotes=designData.quotes;return `<p class="compact-notice">실제 견적을 입력해 비교하세요. 보험사 자동 조회는 연동 전입니다.</p><div class="quote-editors">${quotes.map((q,i)=>`<article class="health-entry" data-quote-id="${esc(q.id)}"><div class="entry-head"><b>비교 견적 ${i+1}</b><button type="button" class="secondary" data-remove-quote="${esc(q.id)}">삭제</button></div>${quoteFields.map(([key,label])=>`<label class="field">${label}<input data-quote-field="${key}" maxlength="1000" value="${esc(q[key]||'')}" ${key==='premium'?'inputmode="numeric"':''}></label>`).join('')}</article>`).join('')}</div><button type="button" class="secondary wide" id="addQuote">+ 보험사 견적 추가</button><div id="comparisonTable">${comparisonTable()}</div>`;}
function comparisonTable(){const quotes=designData.quotes;if(!quotes.length)return '<p class="hint">등록된 견적 없음</p>';return `<div class="comparison-scroll"><table><thead><tr><th>항목</th>${quotes.map(q=>`<th>${esc(q.company||'보험사 미입력')}</th>`).join('')}</tr></thead><tbody>${quoteFields.filter(([k])=>k!=='company').map(([key,title])=>`<tr><th>${title}</th>${quotes.map(q=>`<td>${esc(q[key]||'미입력')}</td>`).join('')}</tr>`).join('')}<tr><th>선택</th>${quotes.map(q=>`<td><label class="choice"><input type="radio" name="selectedQuote" value="${esc(q.id)}" ${designData.selected===q.id?'checked':''}>이 보험 선택</label></td>`).join('')}</tr></tbody></table></div>`;}
function applicationHtml(){const q=designData.quotes.find(q=>q.id===designData.selected);return q?`${rowsHtml([['선택한 보험사',q.company],['상품명',q.product],['월 보험료',parsePremium(q.premium).toLocaleString('ko-KR')+'원'],['주요 보장',q.coverage],['연락처',get('phone')]])}<button type="button" class="primary wide" disabled>모바일 청약서 발급받기</button><p class="compact-notice">보험사 발급 연동 전입니다. 현재 청약서는 발급되지 않습니다.</p>`:'<p>비교 화면에서 보험을 선택해 주세요.</p>';}
function renderDesign(){if(designStage===1&&['failed','expired'].includes(coverageState?.state)){continueCoverageForm();renderCoverageNotice();return;}stopGuideSpeech();$('#designSteps').innerHTML=designStages.map((title,i)=>`<button type="button" class="${i===designStage?'active':''}" data-design-stage="${i}">${title}</button>`).join('');$('#designContent').innerHTML=[insuranceGuideHtml,analysisHtml,recommendationHtml,comparisonHtml,applicationHtml][designStage]();$('#designNext').hidden=designStage===4||(designStage===1&&coverageState?.state!=='completed');$('#designNext').textContent=['내 보험 확인하기',coverageUmbrellaOpen?'분석 후 추천 보기':'다음','보험사별 비교하기','선택한 보험 확인',''][designStage];$('#designError').textContent='';syncDesign();}
function readQuoteEditors(){for(const el of document.querySelectorAll('[data-quote-id]')){const q=designData.quotes.find(x=>x.id===el.dataset.quoteId);if(q)el.querySelectorAll('[data-quote-field]').forEach(input=>q[input.dataset.quoteField]=input.value);}syncDesign();}
async function saveDesign(){syncDesign();if(await persist(false))return true;$('#designError').textContent=status.textContent||'저장하지 못했습니다. 다시 시도해 주세요.';return false;}
$('#designContent').addEventListener('input',e=>{if(e.target.matches('[data-quote-field]')){readQuoteEditors();$('#comparisonTable').innerHTML=comparisonTable();scheduleSave();}});
$('#designContent').addEventListener('change',e=>{if(e.target.matches('[data-self-check]')){const id=e.target.dataset.selfCheck,key=e.target.dataset.checkField;const row=selfCheckRows.find(r=>r.id===id);if(!row?.fields.some(([field])=>field===key))return;designData.selfCheck||={};designData.selfCheck[id]||={};designData.selfCheck[id][key]=e.target.value;designData.selected='';syncDesign();$('#selfCheckResult').innerHTML=selfCheckResultHtml();scheduleSave();} if(e.target.name==='selectedQuote'){designData.selected=e.target.value;syncDesign();scheduleSave();}});
$('#designContent').addEventListener('click',e=>{if(e.target.closest('#addQuote')){readQuoteEditors();if(designData.quotes.length>=5){$('#designError').textContent='최대 5개 견적을 비교할 수 있습니다.';return;}designData.quotes.push({id:crypto.randomUUID()});renderDesign();scheduleSave();}const remove=e.target.closest('[data-remove-quote]');if(remove){readQuoteEditors();designData.quotes=designData.quotes.filter(q=>q.id!==remove.dataset.removeQuote);if(designData.selected===remove.dataset.removeQuote)designData.selected='';renderDesign();scheduleSave();}});
$('#designNext').onclick=async()=>{if(designStage===0){beginCoverage();return;}if(designStage===1&&coverageState?.state!=='completed')return;if(designStage===1&&!coverageUmbrellaOpen){coverageUmbrellaOpen=true;renderCoverage();return;}if(designStage===3){readQuoteEditors();const q=designData.quotes.find(q=>q.id===designData.selected);if(!q||!q.company?.trim()||!q.product?.trim()||!q.coverage?.trim()||parsePremium(q.premium)===null){$('#designError').textContent='보험사·상품명·보험료·보장을 입력한 견적을 선택해 주세요.';return;}}
 const b=$('#designNext');b.disabled=true;try{if(await saveDesign()){designStage++;renderDesign();}}finally{b.disabled=false;}};
$('#designSteps').addEventListener('click',e=>{const b=e.target.closest('[data-design-stage]');if(b&&Number(b.dataset.designStage)<designStage){designStage=Number(b.dataset.designStage);renderDesign();}});
$('#backToReview').onclick=()=>{if(designStage===1&&coverageUmbrellaOpen){coverageUmbrellaOpen=false;renderCoverage();return;}if(designStage>0){designStage--;renderDesign();}else{startConsultation();step=4;show();}};

function showDesignScreen(){
 $('#consultMain').hidden=true;$('#welcome').hidden=true;$('#recordsButton').hidden=true;$('#designScreen').hidden=false;initDesign();
}
function resumeDesignAfterLogin(record){
 if(window.directCoverageEntry||window.coverageEntryPending)return;
 const data=record.data||{};
 const entered=data.designEntered==='1'||(Number(record.step)===4&&data.healthConfirmed==='on');
 if(!entered)return;
 if(!data.healthConfirmationSnapshot&&data.healthConfirmed==='on')form.elements.healthConfirmationSnapshot.value=healthSnapshot();
 if(!healthIsConfirmed())return;
 step=4;form.elements.designEntered.value='1';showCoverageCompletion();
}

let guideSpeech={token:0,state:'idle',parts:[],index:0,utterance:null,timer:null,voice:null};
function guideSpokenText(el){
 const copy=el.cloneNode(true);copy.querySelectorAll('br').forEach(br=>br.replaceWith(' '));
 return copy.textContent
  .replace(/인건비 상승에 따른 부담을 줄이는 데 유리할 수 있습니다/g,'인건비가 올랐을 때, 비용 부담을 줄이는 데 유리할 수 있습니다')
  .replace(/암·뇌·심장/g,'암, 뇌, 심장').replace(/뇌·심장/g,'뇌와 심장').replace(/3세대/g,'삼 세대')
  .replace(/뇌혈관\s*질환/g,'뇌 혈관 질환').replace(/심장질환/g,'심장 질환').replace(/순환계질환/g,'순환계 질환')
  .replace(/간병하는 사람과 받는 사람 모두에게/g,'간병하는 사람과, 받는 사람 모두에게')
  .replace(/치료 기간이 길어질수록 간병인의/g,'치료 기간이 길어질수록, 간병인의')
  .replace(/·/g,', ').replace(/\s+/g,' ').trim();
}
function guideVoice(){
 const voices=window.speechSynthesis.getVoices().filter(v=>/^ko(?:-|_|$)/i.test(v.lang));
 // Respect the device's preferred Korean voice; prefer explicitly natural voices when offered.
 return voices.find(v=>/natural|neural|자연/i.test(v.name))||voices.find(v=>v.default)||voices[0]||null;
}
if('speechSynthesis' in window){
 window.speechSynthesis.getVoices();
 window.speechSynthesis.addEventListener('voiceschanged',()=>{if(!guideSpeech.utterance)guideSpeech.voice=guideVoice();});
}
function guideParts(){
 const audioSource=document.createElement("div");audioSource.innerHTML=legacyInsuranceGuideHtml();
 const parts=[];
 const add=(text,pause)=>{if(text)parts.push({text:/[.!?。]$/.test(text)?text:text+'.',pause});};
 const title=audioSource.querySelector('.visual-guide h2'),intro=audioSource.querySelector('.visual-guide .budget-picture strong');
 if(title)add(guideSpokenText(title),350);if(intro)add(guideSpokenText(intro),500);
 audioSource.querySelectorAll('.visual-guide .picture-card').forEach(card=>{
  const heading=card.querySelector('h3'),caption=card.querySelector('.reason-caption');
  add([heading,caption].filter(Boolean).map(guideSpokenText).join('. '),250);
  const body=card.querySelector('.reason-body');
  const sentences=body?(guideSpokenText(body).match(/[^.!?。]+[.!?。]*/g)||[]):[];
  // Keep connected sentences in one utterance so the voice retains its intonation.
  // Bound the length for mobile speech engines that struggle with long passages.
  let paragraph='';
  sentences.forEach(text=>{
   text=text.trim();
   if(paragraph&&paragraph.length+text.length>160){add(paragraph,200);paragraph='';}
   paragraph+=(paragraph?' ':'')+text;
  });
  add(paragraph,550);
 });
 audioSource.querySelectorAll('.visual-guide .integrated-treatment h4,.visual-guide .integrated-treatment p').forEach(el=>{
  add(guideSpokenText(el),el.tagName==='H4'?250:400);
 });
 return parts;
}
function updateGuideAudio(message=''){
 const play=$('#listenGuide'),stop=$('#stopGuide'),output=$('#guideAudioStatus');
 if(play)play.textContent=guideSpeech.state==='playing'?'일시정지':guideSpeech.state==='paused'?'계속 듣기':'음성으로 듣기';
 if(stop)stop.hidden=guideSpeech.state==='idle';if(output)output.textContent=message;
}
function stopGuideSpeech(){
 guideSpeech.token++;clearTimeout(guideSpeech.timer);guideSpeech.timer=null;guideSpeech.state='idle';guideSpeech.utterance=null;
 if('speechSynthesis' in window)window.speechSynthesis.cancel();updateGuideAudio();
}
function speakGuidePart(token){
 if(token!==guideSpeech.token||guideSpeech.state!=='playing')return;
 if(guideSpeech.index>=guideSpeech.parts.length){guideSpeech.state='idle';guideSpeech.utterance=null;updateGuideAudio('듣기 완료');return;}
 const part=guideSpeech.parts[guideSpeech.index];
 const speech=new SpeechSynthesisUtterance(part.text);guideSpeech.utterance=speech;
 speech.lang='ko-KR';speech.rate=1; speech.pitch=1;
 if(!guideSpeech.voice)guideSpeech.voice=guideVoice();if(guideSpeech.voice)speech.voice=guideSpeech.voice;
 speech.onend=()=>{if(token!==guideSpeech.token)return;guideSpeech.utterance=null;guideSpeech.index++;guideSpeech.timer=setTimeout(()=>speakGuidePart(token),part.pause);};
 speech.onerror=e=>{if(token!==guideSpeech.token)return;stopGuideSpeech();updateGuideAudio('음성을 재생하지 못했습니다. 다시 눌러주세요.');};
 window.speechSynthesis.speak(speech);
}
function toggleGuideSpeech(){
 if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined'){updateGuideAudio('이 브라우저는 음성 읽기를 지원하지 않습니다.');return;}
 if(guideSpeech.state==='playing'){
  // Cancel at the current sentence so mobile browsers can reliably resume it.
  guideSpeech.token++;clearTimeout(guideSpeech.timer);guideSpeech.timer=null;guideSpeech.state='paused';window.speechSynthesis.cancel();guideSpeech.utterance=null;updateGuideAudio('일시정지');return;
 }
 if(guideSpeech.state==='idle'){
  const parts=guideParts();guideSpeech.voice=guideVoice();
  if(!parts.length)return;guideSpeech.parts=parts;guideSpeech.index=0;
 }
 guideSpeech.state='playing';const token=++guideSpeech.token;updateGuideAudio('읽는 중');speakGuidePart(token);
}
$('#designContent').addEventListener('click',e=>{if(e.target.closest('#listenGuide'))toggleGuideSpeech();if(e.target.closest('#stopGuide'))stopGuideSpeech();});
window.addEventListener('pagehide',stopGuideSpeech);

function insuranceGuideHtml(){return `<section class="visual-guide"><div class="guide-audio" role="group" aria-label="음성 안내"><button type="button" class="secondary" id="listenGuide">음성으로 듣기</button><button type="button" class="secondary" id="stopGuide" hidden>정지</button><span id="guideAudioStatus" role="status"></span></div><h2>내 보험 확인하기</h2></section>`;}
