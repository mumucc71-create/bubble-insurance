(async()=>{
const api='https://isnhhkqorpntnsepiixw.supabase.co/functions/v1/insurance-api';
const original=window.fetch.bind(window),savedKey='insurance-admin-device-v1',pendingKey='insurance-admin-pair-pending-v1';let token='';
const message=document.getElementById('connectionMessage');
window.fetch=(path,options={})=>{if(typeof path!=='string'||!path.startsWith('/api/'))return original(path,options);const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+token);return original(api+path,{...options,headers,credentials:'omit'});};
try{
 const code=new URLSearchParams(location.hash.slice(1)).get('connect');
 let pending;
 if(code&&/^[a-f0-9]{64}$/.test(code)){
  try{pending=JSON.parse(localStorage.getItem(pendingKey)||'null');}catch{}
  if(pending?.code!==code){pending={code,token:'d_'+[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('')};localStorage.setItem(pendingKey,JSON.stringify(pending));}
  history.replaceState(null,'',location.pathname+location.search);
 }else{try{pending=JSON.parse(localStorage.getItem(pendingKey)||'null');}catch{}}
 if(pending){
  message.textContent='이 기기를 연결하고 있습니다.';
  const r=await original(api+'/api/admin/device-pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending),credentials:'omit'});const data=await r.json();
  if(!r.ok)throw Error(data.error||'기기 연결을 확인해 주세요.');
  localStorage.setItem(savedKey,pending.token);localStorage.removeItem(pendingKey);
 }
 token=localStorage.getItem(savedKey)||'';
 if(!/^d_[a-f0-9]{64}$/.test(token)){message.textContent='처음 한 번만 이 기기용 연결 주소를 열어 주세요. 연결 후에는 이 주소로 바로 이용할 수 있습니다.';return;}
 message.textContent='연결된 기기로 열고 있습니다.';
 const check=await window.fetch('/api/admin/session');if(!check.ok){const data=await check.json();throw Error(data.error||'기기 연결을 확인해 주세요.');}
 document.getElementById('deviceConnection').hidden=true;document.querySelector('main').hidden=false;
 const script=document.createElement('script');script.src='admin.js?v=device-v1';document.body.append(script);
}catch(e){message.textContent=e.message||'연결을 확인하고 다시 열어 주세요.';}
})();
