(()=>{
 const panel=document.getElementById('callbackAdmin');if(!panel)return;
 const BASE='https://isnhhkqorpntnsepiixw.supabase.co';
 const body=panel.querySelector('#callbackList'),status=panel.querySelector('#callbackAdminStatus'),count=panel.querySelector('#callbackCount'),refresh=panel.querySelector('#callbackRefresh'),logout=panel.querySelector('#callbackLogout'),notify=panel.querySelector('#callbackNotify');
 let session=null,busy=false,timer=null,previous=null,stopped=false,generation=0;
 const message=t=>status.textContent=t;
 const safeJson=async r=>{try{return await r.json()}catch{return {}}};
 const SESSION_KEY='bubble-insurance.callback-admin.device.v1';
 const valid=s=>typeof s==='string'&&/^cb_[0-9a-f]{64}$/.test(s);
 function readSession(){try{const s=localStorage.getItem(SESSION_KEY);return valid(s)?s:null;}catch{return null;}}
 function reset(forget=true){counterAuthorized=false;syncCounterControls();counterStatus.textContent='숫자를 수정하려면 관리자 연결이 필요합니다.';generation++;session=null;previous=null;clearTimeout(timer);if(forget)try{localStorage.removeItem(SESSION_KEY);}catch{}body.replaceChildren();count.textContent='전용 주소 필요';count.classList.remove('callback-active');refresh.hidden=true;logout.hidden=true;notify.hidden=true;}
 function restore(){
  const hash=new URLSearchParams(location.hash.slice(1)),incoming=hash.get('access');
  if(valid(incoming)){
   session={access:incoming};
   try{localStorage.setItem(SESSION_KEY,incoming);if(readSession()===incoming){hash.delete('access');history.replaceState(null,'',location.pathname+location.search+(hash.size?'#'+hash.toString():''));}}catch{}
  }else{const saved=readSession();if(saved)session={access:saved};}
  if(!session){reset(false);message('본인 전용 관리자 주소로 열어 주세요.');loadPublicCount();return;}
  refresh.hidden=false;logout.hidden=false;notify.hidden=false;message('예약 목록을 확인하고 있습니다.');loadPublicCount();load();
 }
 function schedule(){clearTimeout(timer);if(session&&!stopped&&!document.hidden)timer=setTimeout(load,15000);}
 const counterPanel=document.createElement('section');
 counterPanel.hidden=false;counterPanel.style.cssText='padding:12px;margin:12px 0;border:1px solid #654456;border-radius:12px;';
 counterPanel.innerHTML='<strong>누적 상담 신청 건수</strong><h2 id="applicationTotal" style="color:#ffb4d6;margin:8px 0">—</h2><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><button type="button" id="applicationPlus" style="margin:0" disabled>+1건</button><input disabled type="number" id="applicationValue" min="0" max="100000000" step="1" aria-label="누적 신청 건수" style="width:120px"><button type="button" id="applicationSave" style="margin:0" disabled>숫자 저장</button></div><p id="applicationStatus" role="status" style="margin:6px 0"></p><small>기존에 실제 접수한 상담을 포함하여 집계합니다.</small>';
 panel.before(counterPanel);
 const totalEl=counterPanel.querySelector('#applicationTotal'),valueEl=counterPanel.querySelector('#applicationValue'),plus=counterPanel.querySelector('#applicationPlus'),save=counterPanel.querySelector('#applicationSave'),counterStatus=counterPanel.querySelector('#applicationStatus');
 let latestCount=null,counterBusy=false,counterAuthorized=false;
 function syncCounterControls(){const disabled=!counterAuthorized||!latestCount||counterBusy;plus.disabled=save.disabled=valueEl.disabled=disabled;}
 async function loadPublicCount(){const g=generation;try{const res=await fetch(BASE+'/functions/v1/insurance-api/api/application-count',{cache:'no-store',signal:AbortSignal.timeout(12000)});const d=await safeJson(res);if(res.ok&&g===generation&&!counterBusy)renderCount(d);}catch{}}
 function renderCount(d){if(!d||!Number.isInteger(d.manual)||!Number.isInteger(d.online))return;latestCount=d;const total=d.manual+d.online;counterPanel.hidden=false;totalEl.textContent=total.toLocaleString('ko-KR')+'건';if(document.activeElement!==valueEl)valueEl.value=total;syncCounterControls();}
 async function updateCount(payload){
  if(!session||!counterAuthorized||counterBusy)return;counterBusy=true;syncCounterControls();counterStatus.textContent='저장 중…';
  try{const res=await fetch(BASE+'/functions/v1/insurance-api/api/admin/application-count',{method:'POST',headers:{Authorization:'Bearer '+session.access,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});const d=await safeJson(res);if([401,403].includes(res.status)){reset();throw Error('관리자 연결을 다시 확인해 주세요.');}if(!res.ok)throw Error(d.error||'저장하지 못했습니다.');renderCount(d);valueEl.value=d.manual+d.online;counterStatus.textContent='저장 완료';}catch(e){counterStatus.textContent=e.message;}finally{counterBusy=false;syncCounterControls();}
 }
 plus.onclick=()=>updateCount({increment:1});
 save.onclick=()=>{const value=Number(valueEl.value);if(!latestCount||valueEl.value===''||!Number.isInteger(value)||value<latestCount.online||value>100000000){counterStatus.textContent='실제 온라인 접수 건수 이상의 숫자를 입력해 주세요.';return;}updateCount({manual:value-latestCount.online});};
 function render(data){
  counterAuthorized=true;if(!counterBusy){if(data.applicationCount)renderCount(data.applicationCount);else loadPublicCount();}syncCounterControls();if(counterStatus.textContent==='숫자를 수정하려면 관리자 연결이 필요합니다.')counterStatus.textContent='';
  const n=Number(data.pending);count.textContent='예약 대기 '+n+'건';
  count.classList.toggle('callback-active',n>0);
  body.replaceChildren();
  for(const item of data.items){
   const card=document.createElement('article');card.className='callback-item';
   const title=document.createElement('strong');title.textContent=item.customer_name+' · '+({requested:'접수 대기',confirmed:'확정',completed:'완료',cancelled:'취소'}[item.status]||item.status);
   const when=document.createElement('p');const kind={direct:'바로 전화',callback:'전화 예약',meeting:'만남 예약'}[item.consultation_kind]||'전화 예약';when.textContent=kind+(item.preferred_date?' · 희망 일시: '+item.preferred_date+' '+item.time_slot:'');
   const created=document.createElement('small');created.textContent='접수: '+new Date(item.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});

   const phone=document.createElement('a');phone.textContent=item.phone||'';
   if(/^0[0-9]{8,10}$/.test(item.phone||''))phone.href='tel:'+item.phone;
   card.append(title,when);if(item.phone)card.append(phone);card.append(created);
   if(item.birth_date){const birth=document.createElement('p');birth.textContent='생년월일: '+item.birth_date;card.append(birth);}
   const questionTitles={"surveyTarget":"상담 대상 유형을 선택해 주세요.","surveyPeople":"가장 걱정되는 대상을 모두 선택해 주세요.","surveyRisks":"개인적으로 가장 걱정되는 위험을 모두 선택해 주세요.","surveyFamily":"가족 책임과 관련해 해당되는 것을 모두 선택해 주세요.","surveyCarer":"내가 장기간 아프거나 간병이 필요하면 누가 돌봐줄 수 있나요?","surveyIncome":"아프거나 다쳐서 3~6개월 일을 못 하면 생활비가 줄어드나요?","surveyHistory":"보험 상담에 참고할 가족력을 모두 선택해 주세요.","surveyAccident":"사고나 상해 위험과 관련해 해당되는 것을 모두 선택해 주세요.","surveyExisting":"현재 준비되어 있는 보험을 모두 선택해 주세요.","surveyDirection":"보험 설계에서 선호하는 방향을 모두 선택해 주세요.","budget":"월 보험료는 어느 정도가 편하신가요?"};
   if(item.survey_answers&&Object.keys(item.survey_answers).length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='설문 답변 보기';details.append(summary);for(const [k,label] of Object.entries(questionTitles)){const v=item.survey_answers[k];if(!v)continue;const q=document.createElement('p');q.textContent=label;const answer=document.createElement('p');answer.textContent=Array.isArray(v)?v.join(', '):String(v);answer.style.color='#ffb4d6';details.append(q,answer);}card.append(details);}
   body.append(card);
  }
  if(!data.items.length){const p=document.createElement('p');p.textContent='접수된 상담 요청이 없습니다.';body.append(p);}
  const ids=new Set(data.items.filter(x=>x.status==='requested').map(x=>x.id));
  const fresh=previous===null?0:[...ids].filter(id=>!previous.has(id)).length;
  previous=ids;
  if(fresh){
   message('새 상담 요청 '+fresh+'건이 접수되었습니다.');

  }else message((readSession()?'이 기기 연결됨':'전용 주소로 연결됨')+' · 마지막 확인 '+new Date().toLocaleTimeString('ko-KR'));
 }
 async function load(){
  if(!session||busy||stopped)return;
  busy=true;refresh.disabled=true;const activeGeneration=generation;
  try{
   const getReservations=()=>fetch(BASE+'/functions/v1/insurance-api/api/admin/callback-reservations',{headers:{Authorization:'Bearer '+session.access},cache:'no-store',signal:AbortSignal.timeout(12000)});
   let res=await getReservations();
   if(activeGeneration!==generation)return;
   const data=await safeJson(res);
   if(activeGeneration!==generation)return;
   if([401,403].includes(res.status)){reset();throw Error('전용 접속 주소를 다시 열어 주세요.');}
   if(!res.ok||!Array.isArray(data.items)||!Number.isInteger(data.pending))throw Error('예약 정보를 불러오지 못했습니다.');
   render(data);
  }catch(e){counterAuthorized=false;syncCounterControls();message(e.message||'예약 조회 실패');if(session)count.textContent='조회 오류 · 다시 확인';}
  finally{busy=false;refresh.disabled=false;schedule();}
 }
 refresh.onclick=load;
 logout.onclick=()=>{reset();message('이 기기의 접속 정보가 삭제되었습니다. 전용 주소로 다시 열 수 있습니다.');};
 async function pushApi(action,payload={}){
  if(!session)throw Error('전용 접속 주소를 열어 주세요.');
  const res=await fetch(BASE+'/functions/v1/insurance-api/api/admin/callback-push/'+action,{method:'POST',headers:{Authorization:'Bearer '+session.access,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
  const d=await safeJson(res);if(!res.ok)throw Error(d.error||'알림 연결에 실패했습니다.');return d;
 }
 const supportsPush=()=>('Notification' in window)&&('serviceWorker' in navigator)&&('PushManager' in window);
 const decodeKey=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0));
 notify.onclick=async()=>{
  if(!supportsPush()){message('이 기기는 웹 푸시를 지원하지 않습니다. 안드로이드 Chrome에서 열어 주세요.');return;}
  notify.disabled=true;
  try{
   const permission=await Notification.requestPermission();
   if(permission!=='granted')throw Error('휴대폰 브라우저의 알림 권한을 허용해 주세요.');
   message('휴대폰 푸시 알림을 연결하고 있습니다.');
   await navigator.serviceWorker.register('./callback-sw.js',{scope:'./'});
   const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('알림 준비 시간이 초과되었습니다.')),15000))]);
   if(!reg.scope.endsWith('/bubble-insurance/admin/'))throw Error('관리자 앱 알림 범위를 확인해 주세요.');
   const keys=await pushApi('key');
   if(typeof keys.publicKey!=='string')throw Error('알림 설정을 불러오지 못했습니다.');
   const desired=decodeKey(keys.publicKey);
   let sub=await reg.pushManager.getSubscription();
   if(sub){const oldKey=new Uint8Array(sub.options.applicationServerKey||[]);if(oldKey.length!==desired.length||oldKey.some((v,i)=>v!==desired[i])){await sub.unsubscribe();sub=null;}}
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:desired});
   const saved=await pushApi('subscribe',{endpoint:sub.endpoint});
   if(saved.ok!==true)throw Error('알림 등록을 확인하지 못했습니다.');
   const test=await pushApi('test',{endpoint:sub.endpoint});
   if(test.accepted>0){notify.textContent='알림 다시 테스트';message('푸시 등록 완료 · 테스트 알림을 전송했습니다. 휴대폰 알림을 확인해 주세요.');}
   else message('푸시 등록은 되었으나 테스트 전송이 실패했습니다. 다시 확인해 주세요.');
  }catch(e){message(e.message||'알림 설정에 실패했습니다.');}
  finally{notify.disabled=false;}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else load();});
 window.addEventListener('storage',e=>{if(e.key!==SESSION_KEY)return;if(!e.newValue){reset(false);return;}const saved=readSession();if(saved&&!busy){session={access:saved};refresh.hidden=false;logout.hidden=false;notify.hidden=false;load();}});
 window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);});window.addEventListener('pageshow',e=>{if(e.persisted){stopped=false;restore();}});
 restore();
})();