let profileKey='',profileReady=false,saveTimer,saveQueue=Promise.resolve(),changeVersion=0,loadingRecord=false,pendingRecord=null,profileRequest=0;
const status=$('#saveStatus');
function collect(){const data={};for(const [k,v]of new FormData(form)){if(['concerns','types','benefits'].includes(k)||['surveyTarget','surveyPeople','surveyRisks','surveyFamily','surveyCarer','surveyIncome','surveyHistory','surveyAccident','surveyExisting','surveyDirection'].includes(k)){(data[k]??=[]).push(v);}else data[k]=v;}return data;}
function identityKey(){return [get('name').trim(),get('rrnFront'),get('rrnBack')].join('|');}
function identityComplete(){return get('name').trim()&&/^\d{6}$/.test(get('rrnFront'))&&/^\d{7}$/.test(get('rrnBack'));}
async function api(path,payload){const response=await fetch('/api/'+path,{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});let result;try{result=await response.json();}catch{throw new Error('연결을 확인하고 다시 시도해 주세요.');}if(!response.ok)throw new Error(result.error||'처리하지 못했습니다.');return result;}
function applyRecord(record){startConsultation();loadingRecord=true;clearTimeout(saveTimer);form.reset();removedBenefits.clear();for(const value of record.removedBenefits||[])removedBenefits.add(value);for(const el of form.elements){if(!el.name)continue;const v=record.data[el.name];if(el.type==='checkbox'||el.type==='radio')el.checked=Array.isArray(v)?v.includes(el.value):v===el.value;else el.value=v??'';}form.elements.phone.value=formatPhone(get('phone'));form.elements.rrnFull.value=splitRrn(get('rrnFront')+get('rrnBack')).display;qs.forEach(([key])=>$('#detail-'+key).hidden=get(key)==='없음'||!get(key));form.elements.current.disabled=!!get('currentUnknown');window.dispatchEvent(new Event('health-restore'));window.dispatchEvent(new Event('existing-restore'));step=record.step||0;show();profileKey=identityKey();profileReady=true;pendingRecord=null;$('#profileNotice').hidden=true;$('#confirmation').hidden=true;status.textContent=record.status+' · 불러왔어요';loadingRecord=false;changeVersion++;resumeDesignAfterLogin(record);window.dispatchEvent(new Event('profile-ready'));}
const basicProfileFields=['name','rrnFront','rrnBack','phone','job','driving','address','height','weight'];
async function registerProfile(){
 if(loadingRecord||!identityComplete())return false;
 if(profileReady&&profileKey===identityKey())return true;
 memberLookupSeq++;const key=identityKey(),request=++profileRequest;clearTimeout(saveTimer);status.textContent='가입 처리 중…';
 try{
  const data=Object.fromEntries(['name','rrnFront','rrnBack'].map(k=>[k,get(k)]));
  const result=await api('register',{data});
  if(request!==profileRequest||key!==identityKey())return false;
  applyRecord(result.record);step=1;show();status.textContent='회원 가입 완료';return true;
 }catch(e){if(request===profileRequest){profileReady=false;profileKey='';status.textContent=e.message;fail(e.message);}return false;}
}
async function registerAndContinue(){
 const button=$('#next');button.disabled=true;button.textContent='가입 처리 중…';
 try{if(await registerProfile()){step=1;show();scheduleSave();}}
 finally{button.disabled=false;if(step===0)button.textContent='다음';}
}

function persist(send=false){clearTimeout(saveTimer);if(!identityComplete()){status.textContent='이름과 주민등록번호를 입력하면 임시저장할 수 있어요.';return Promise.resolve(false);}if(!profileReady||profileKey!==identityKey()){status.textContent='먼저 회원 가입을 완료해 주세요.';return Promise.resolve(false);}const key=profileKey,version=changeVersion;const payload={data:collect(),step,removedBenefits:[...removedBenefits]};status.textContent=send?'보내는 중…':'저장 중…';const operation=saveQueue.then(async()=>{try{const result=await api(send?'send':'save',payload);if(key===identityKey()){status.textContent=(send?'보내기 완료':'임시저장 완료')+' · '+new Date(result.updatedAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});if(send){$('#confirmation').hidden=false;$('#confirmation').textContent='접수 완료 · 설계에 3시간~하루 정도 소요됩니다.';$('#confirmation').scrollIntoView({block:'center',behavior:'smooth'});}if(version!==changeVersion)scheduleSave();}return true;}catch(e){status.textContent=e.message;return false;}});saveQueue=operation.then(()=>{});return operation;}
function scheduleSave(){if(loadingRecord)return;clearTimeout(saveTimer);if(profileReady&&profileKey===identityKey()){status.textContent='저장 대기';saveTimer=setTimeout(()=>persist(false),1200);}}
async function sendConsultation(){if(!profileReady){await registerProfile();if(!profileReady)return;}$('#next').disabled=true;try{await persist(true);}finally{$('#next').disabled=false;}}

form.addEventListener('input',e=>{if(loadingRecord)return;changeVersion++;if(['name','rrnFull'].includes(e.target.name)&&identityKey()!==profileKey){profileReady=false;profileRequest++;profileKey='';pendingRecord=null;$('#profileNotice').hidden=true;}scheduleSave();});
form.addEventListener('change',()=>{changeVersion++;scheduleSave();});
$('#summary').addEventListener('click',e=>{if(e.target.closest('[data-remove-benefit],#restoreBenefits')){changeVersion++;scheduleSave();}});
$('#saveDraft').onclick=async()=>{if(!profileReady){if(step===0&&valid())await registerAndContinue();}else await persist(false);};
$('#next').addEventListener('click',()=>{if(step<4)scheduleSave();});
$('#back').addEventListener('click',scheduleSave);
$('#closeRecords').onclick=()=>$('#recordsDialog').close();
$('#recordsButton').onclick=async()=>{$('#recordsDialog').showModal();$('#recordsList').textContent='불러오는 중…';try{await saveQueue;const result=await api('list',{});const items=result.items.sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));$('#recordsList').innerHTML=items.length?items.map(item=>`<button type="button" class="record-item" data-record="${esc(item.id)}"><b>${esc(item.name||'고객')}</b><span>${esc(item.status||'임시저장')}</span><small>${esc(new Date(item.updatedAt).toLocaleString('ko-KR'))}</small></button>`).join(''):'아직 저장한 내역이 없어요.';if(result.truncated)$('#recordsList').insertAdjacentHTML('beforeend','<p>목록에 표시할 수 있는 최대 200건입니다.</p>');}catch(e){$('#recordsList').textContent=e.message;}};
$('#recordsList').addEventListener('click',async e=>{const button=e.target.closest('[data-record]');if(!button)return;button.disabled=true;try{await saveQueue;const record=await api('load',{id:button.dataset.record});applyRecord(record);$('#recordsDialog').close();}catch(error){status.textContent=error.message;}finally{button.disabled=false;}});

let memberLookupSeq=0,memberLookupTimer;
function memberInput(source){return source==='welcome'?{name:$('#memberName').value.trim(),rrnFront:$('#memberFront').value,rrnBack:$('#memberBack').value}:{name:get('name').trim(),rrnFront:get('rrnFront'),rrnBack:get('rrnBack')};}
function memberIdentity(data){return [data.name,data.rrnFront,data.rrnBack].join('|');}
function queueMemberLookup(source){
 clearTimeout(memberLookupTimer);const request=++memberLookupSeq;
 const data=memberInput(source),output=source==='welcome'?$('#memberStatus'):status;
 if(!data.name||!/^\d{6}$/.test(data.rrnFront)||!/^\d{7}$/.test(data.rrnBack)){output.textContent='';return;}
 if(source==='form'&&profileReady&&identityKey()===profileKey)return;
 output.textContent='회원 확인 중…';
 memberLookupTimer=setTimeout(async()=>{
  try{
   const result=await api('profile',{data});
   if(request!==memberLookupSeq||memberIdentity(data)!==memberIdentity(memberInput(source)))return;
   if(!result.record){output.textContent='가입 내역이 없습니다.';return;}
   clearTimeout(saveTimer);applyRecord(result.record);
   if(step===0){step=1;show();}
   status.textContent='가입 회원입니다. 자동 로그인되었습니다.';
   $('#memberStatus').textContent='가입 회원입니다.';
   $('#memberFront').value='';$('#memberBack').value='';$('#memberRrn').value='';
   
  }catch(e){if(request===memberLookupSeq)output.textContent=e.message;}
 },500);
}
for(const id of ['memberName','memberRrn']){
 const input=$('#'+id);input.addEventListener('input',e=>{if(id==='memberRrn'){const rrn=rrnFromInput(input,e);input.value=rrn.display;$('#memberFront').value=rrn.front;$('#memberBack').value=rrn.back;}queueMemberLookup('welcome');});
 input.addEventListener('blur',()=>queueMemberLookup('welcome'));
}
for(const name of ['name','rrnFull'])form.elements[name].addEventListener('input',()=>{if(!loadingRecord&&step===0)queueMemberLookup('form');});
$('#startConsult').onclick=()=>{
 memberLookupSeq++;clearTimeout(memberLookupTimer);
 const data=memberInput('welcome');for(const name of ['name','rrnFront','rrnBack'])if(data[name])form.elements[name].value=data[name];
 form.elements.rrnFull.value=splitRrn(get('rrnFront')+get('rrnBack')).display;startConsultation();
 if(identityComplete())queueMemberLookup('form');
};

// Reuse saved member records from this owner's existing server-side store.
let savedMemberRequest=0;
for(const source of ['welcome','form']){
 const nameInput=source==='welcome'?$('#memberName'):form.elements.name;
 nameInput.parentElement.insertAdjacentHTML('afterend',`<div id="savedMembers-${source}" class="saved-members" hidden aria-live="polite"></div>`);
 const inputs=source==='welcome'?['memberName','memberRrn'].map(id=>$('#'+id)):[ 'name','rrnFull'].map(name=>form.elements[name]);
 for(const input of inputs){input.addEventListener('focus',()=>showSavedMembers(source));input.addEventListener('click',()=>{if($('#savedMembers-'+source).hidden)showSavedMembers(source);});input.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#savedMembers-'+source).hidden=true;savedMemberRequest++;}});}
 $('#savedMembers-'+source).addEventListener('click',async e=>{
  const button=e.target.closest('[data-saved-member]');if(!button)return;
  const request=++savedMemberRequest;memberLookupSeq++;clearTimeout(memberLookupTimer);button.disabled=true;
  const output=source==='welcome'?$('#memberStatus'):status;
  try{
   if(profileReady&&profileKey===identityKey()){if(!await persist(false))throw new Error(status.textContent);}
   await saveQueue;const record=await api('load',{id:button.dataset.savedMember});if(request!==savedMemberRequest)return;
   for(const [id,key] of [['memberName','name'],['memberFront','rrnFront'],['memberBack','rrnBack']])$('#'+id).value=record.data[key]||'';
   $('#memberRrn').value=splitRrn((record.data.rrnFront||'')+(record.data.rrnBack||'')).display;applyRecord(record);if(step===0){step=1;show();}
   $('#savedMembers-welcome').hidden=true;$('#savedMembers-form').hidden=true;
   status.textContent='가입 회원입니다. 자동 로그인되었습니다.';$('#memberStatus').textContent='가입 회원입니다.';
   
  }catch(error){output.textContent=error.message;}finally{button.disabled=false;}
 });
}
async function showSavedMembers(source){
 const request=++savedMemberRequest,panel=$('#savedMembers-'+source);
 panel.hidden=false;panel.textContent='이전 입력 불러오는 중…';
 try{await saveQueue;const result=await api('list',{});if(request!==savedMemberRequest)return;
 const items=result.items.sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
 panel.innerHTML=items.length?`<b>이전에 입력한 회원</b>${items.map(item=>`<button type="button" class="record-item" data-saved-member="${esc(item.id)}"><strong>${esc(item.name||'고객')}</strong><small>${esc(new Date(item.updatedAt).toLocaleString('ko-KR'))}</small></button>`).join('')}`:'이전에 입력한 회원이 없습니다.';
 }catch(error){if(request===savedMemberRequest)panel.textContent=error.message;}
}
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('.saved-members')||['memberName','memberRrn'].includes(e.target.id)||['name','rrnFull'].includes(e.target.name))return;
 savedMemberRequest++;$('#savedMembers-welcome').hidden=true;$('#savedMembers-form').hidden=true;
});
