(()=>{
 const panel=document.getElementById('callbackAdmin');if(!panel)return;
 const BASE='https://isnhhkqorpntnsepiixw.supabase.co';
 const KEY='sb_publishable_W1o4IMAHrP00Os2XGOKJ9Q_rWcXJLpe';
 const login=panel.querySelector('#callbackLogin'),body=panel.querySelector('#callbackList'),status=panel.querySelector('#callbackAdminStatus'),count=panel.querySelector('#callbackCount'),refresh=panel.querySelector('#callbackRefresh'),logout=panel.querySelector('#callbackLogout'),notify=panel.querySelector('#callbackNotify');
 let session=null,busy=false,timer=null,previous=null,stopped=false,generation=0;
 const message=t=>status.textContent=t;
 const safeJson=async r=>{try{return await r.json()}catch{return {}}};
 const authHeaders={apikey:KEY,'Content-Type':'application/json'};
 const SESSION_KEY='bubble-insurance.callback-admin.session.v1';
 function readSession(){try{const s=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');return s&&typeof s.access==='string'&&typeof s.refresh==='string'&&Number.isFinite(s.expires)?s:null;}catch{return null;}}
 function storeSession(s){session=s;try{localStorage.setItem(SESSION_KEY,JSON.stringify(s));return readSession()?.refresh===s.refresh;}catch{return false;}}
 function signedInView(){login.hidden=true;refresh.hidden=false;logout.hidden=false;notify.hidden=false;}
 function reset(forget=true){generation++;session=null;previous=null;clearTimeout(timer);if(forget)try{localStorage.removeItem(SESSION_KEY);}catch{}body.replaceChildren();count.textContent='로그인 필요';count.classList.remove('callback-active');login.hidden=false;refresh.hidden=true;logout.hidden=true;notify.hidden=true;}
 function restore(){const saved=readSession();if(!saved){reset(false);message('이 브라우저에 저장된 로그인 세션이 없습니다. 한 번 로그인해 주세요.');return;}session=saved;signedInView();message('저장된 로그인 확인 중…');load();}
 async function renewSession(activeGeneration,force=false){
  const run=async()=>{
   if(activeGeneration!==generation||!session)return;
   const stored=readSession();if(stored&&stored.refresh!==session.refresh)session=stored;
   if(!force&&session.expires>Date.now()+60000)return;
   const res=await fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:authHeaders,body:JSON.stringify({refresh_token:session.refresh}),signal:AbortSignal.timeout(12000)});
   const d=await safeJson(res);if(activeGeneration!==generation)return;
   if(!res.ok||!d.access_token||!d.refresh_token){if([400,401,403].includes(res.status)){reset();throw Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');}throw Error('로그인 갱신 연결 오류 · 다시 확인해 주세요.');}
   storeSession({access:d.access_token,refresh:d.refresh_token,expires:Date.now()+Number(d.expires_in||3600)*1000});
  };
  if(navigator.locks?.request)await navigator.locks.request(SESSION_KEY,run);else await run();
 }
 function schedule(){clearTimeout(timer);if(session&&!stopped&&!document.hidden)timer=setTimeout(load,15000);}
 function render(data){
  const n=Number(data.pending);count.textContent='예약 대기 '+n+'건';
  count.classList.toggle('callback-active',n>0);
  body.replaceChildren();
  for(const item of data.items){
   const card=document.createElement('article');card.className='callback-item';
   const title=document.createElement('strong');title.textContent=item.customer_name+' · '+({requested:'접수 대기',confirmed:'확정',completed:'완료',cancelled:'취소'}[item.status]||item.status);
   const when=document.createElement('p');when.textContent='희망 일시: '+item.preferred_date+' '+item.time_slot;
   const created=document.createElement('small');created.textContent='접수: '+new Date(item.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
   const phone=document.createElement('a');phone.textContent=item.phone;
   if(/^0[0-9]{8,10}$/.test(item.phone))phone.href='tel:'+item.phone;
   card.append(title,when,phone,created);body.append(card);
  }
  if(!data.items.length){const p=document.createElement('p');p.textContent='접수된 전화 예약이 없습니다.';body.append(p);}
  const ids=new Set(data.items.filter(x=>x.status==='requested').map(x=>x.id));
  const fresh=previous===null?0:[...ids].filter(id=>!previous.has(id)).length;
  previous=ids;
  if(fresh){
   message('새 전화 예약 '+fresh+'건이 접수되었습니다.');

  }else message((readSession()?'자동 로그인 저장됨':'자동 로그인 저장 불가')+' · 마지막 확인 '+new Date().toLocaleTimeString('ko-KR'));
 }
 async function load(){
  if(!session||busy||stopped)return;
  busy=true;refresh.disabled=true;const activeGeneration=generation;
  try{
   await renewSession(activeGeneration);if(activeGeneration!==generation||!session)return;
   const getReservations=()=>fetch(BASE+'/functions/v1/insurance-api/api/admin/callback-reservations',{headers:{Authorization:'Bearer '+session.access},cache:'no-store',signal:AbortSignal.timeout(12000)});
   let res=await getReservations();
   if(activeGeneration!==generation)return;
   if(res.status===401){await renewSession(activeGeneration,true);if(activeGeneration!==generation||!session)return;res=await getReservations();}
   const data=await safeJson(res);
   if(activeGeneration!==generation)return;
   if(res.status===403){reset();throw Error('예약 관리자 권한이 없습니다. 다시 로그인해 주세요.');}
   if(res.status===401)throw Error('서버가 로그인 확인을 거부했습니다. 저장된 세션을 유지하고 다시 확인합니다.');
   if(!res.ok||!Array.isArray(data.items)||!Number.isInteger(data.pending))throw Error('예약 정보를 불러오지 못했습니다.');
   render(data);
  }catch(e){message(e.message||'예약 조회 실패');if(session)count.textContent='조회 오류 · 다시 확인';}
  finally{busy=false;refresh.disabled=false;schedule();}
 }
 login.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;const button=login.querySelector('button');button.disabled=true;message('로그인 중…');
  const email=login.elements.email.value.trim(),password=login.elements.password.value;
  try{
   const res=await fetch(BASE+'/auth/v1/token?grant_type=password',{method:'POST',headers:authHeaders,body:JSON.stringify({email,password}),signal:AbortSignal.timeout(15000)});
   const data=await safeJson(res);
   if(!res.ok||!data.access_token||!data.refresh_token)throw Error('관리자 이메일과 비밀번호를 확인해 주세요.');
   const persisted=storeSession({access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000});
   signedInView();
   message(persisted?'로그인 저장 완료 · 예약 목록을 확인하고 있습니다.':'현재 브라우저가 로그인 저장을 허용하지 않습니다. 일반 Chrome 창에서 열어 주세요.');
  }catch(e){reset();message(e.message||'로그인 실패');}
  finally{login.elements.password.value='';button.disabled=false;busy=false;if(session)load();}
 });
 refresh.onclick=load;
 logout.onclick=async()=>{const token=session?.access;reset();message('로그아웃되었습니다.');if(token)try{await fetch(BASE+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)})}catch{}};
 async function pushApi(action,payload={}){
  if(!session)throw Error('예약 관리자 로그인이 필요합니다.');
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
 window.addEventListener('storage',e=>{if(e.key!==SESSION_KEY)return;if(!e.newValue){reset(false);return;}const saved=readSession();if(saved){session=saved;signedInView();if(!busy)load();}});
 window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);});window.addEventListener('pageshow',e=>{if(e.persisted){stopped=false;restore();}});
 restore();
})();