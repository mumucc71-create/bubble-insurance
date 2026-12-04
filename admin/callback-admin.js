(()=>{
 const panel=document.getElementById('callbackAdmin');if(!panel)return;
 const BASE='https://isnhhkqorpntnsepiixw.supabase.co';
 const KEY='sb_publishable_W1o4IMAHrP00Os2XGOKJ9Q_rWcXJLpe';
 const login=panel.querySelector('#callbackLogin'),body=panel.querySelector('#callbackList'),status=panel.querySelector('#callbackAdminStatus'),count=panel.querySelector('#callbackCount'),refresh=panel.querySelector('#callbackRefresh'),logout=panel.querySelector('#callbackLogout'),notify=panel.querySelector('#callbackNotify');
 let session=null,busy=false,timer=null,previous=null,stopped=false,generation=0;
 const message=t=>status.textContent=t;
 const safeJson=async r=>{try{return await r.json()}catch{return {}}};
 const authHeaders={apikey:KEY,'Content-Type':'application/json'};
 function reset(){generation++;session=null;previous=null;clearTimeout(timer);body.replaceChildren();count.textContent='로그인 필요';login.hidden=false;refresh.hidden=true;logout.hidden=true;notify.hidden=true;}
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
   if('Notification' in window&&Notification.permission==='granted'){const options={body:'새 예약 '+fresh+'건 · 관리자에서 확인하세요.',tag:'callback-admin'};if('serviceWorker' in navigator){navigator.serviceWorker.register('./callback-notification-sw.js').then(reg=>reg.showNotification('새 전화 예약',options)).catch(()=>{});}else{try{new Notification('새 전화 예약',options)}catch{}}}
  }else message('마지막 확인 '+new Date().toLocaleTimeString('ko-KR'));
 }
 async function load(){
  if(!session||busy||stopped)return;
  busy=true;refresh.disabled=true;const activeGeneration=generation;
  try{
   if(session.expires<=Date.now()+60000){
    const res=await fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:authHeaders,body:JSON.stringify({refresh_token:session.refresh}),signal:AbortSignal.timeout(12000)});
    const d=await safeJson(res);if(activeGeneration!==generation)return;if(!res.ok||!d.access_token||!d.refresh_token){reset();throw Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');}
    session={access:d.access_token,refresh:d.refresh_token,expires:Date.now()+Number(d.expires_in||3600)*1000};
   }
   const res=await fetch(BASE+'/functions/v1/insurance-api/api/admin/callback-reservations',{headers:{Authorization:'Bearer '+session.access},cache:'no-store',signal:AbortSignal.timeout(12000)});
   const data=await safeJson(res);
   if(activeGeneration!==generation)return;
   if([401,403].includes(res.status)){reset();throw Error('예약 관리자 계정으로 다시 로그인해 주세요.');}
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
   session={access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000};
   login.hidden=true;refresh.hidden=false;logout.hidden=false;notify.hidden=!('Notification' in window);
   message('예약 목록을 확인하고 있습니다.');
  }catch(e){reset();message(e.message||'로그인 실패');}
  finally{login.elements.password.value='';button.disabled=false;busy=false;if(session)load();}
 });
 refresh.onclick=load;
 logout.onclick=async()=>{const token=session?.access;reset();message('로그아웃되었습니다.');if(token)try{await fetch(BASE+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)})}catch{}};
 notify.onclick=async()=>{try{const permission=await Notification.requestPermission();message(permission==='granted'?'관리자 화면이 열려 있을 때 신규 예약 알림을 표시합니다.':'브라우저 알림을 허용하지 않았습니다. 화면의 예약 건수를 확인하세요.')}catch{message('이 기기에서는 브라우저 알림을 사용할 수 없습니다.')}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else load();});
 window.addEventListener('pagehide',()=>{stopped=true;reset();});window.addEventListener('pageshow',e=>{if(e.persisted){stopped=false;reset();}});
 reset();
})();