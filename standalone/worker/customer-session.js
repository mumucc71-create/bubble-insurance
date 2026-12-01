// Guest capability is scoped to this browser; it never confers administrator rights.
const customerSubjects=new WeakMap();
const CUSTOMER_COOKIE='__Host-insurance-customer';
function customerPrincipal(req){return operatorPrincipal(req)||customerSubjects.get(req)||null;}
async function customerSession(req,env){
 const path=new URL(req.url).pathname;
 const customerApi=['/api/list','/api/load','/api/profile','/api/register','/api/save','/api/send','/api/survey-submit'].includes(path)||path.startsWith('/api/coverage/');
 if(operatorPrincipal(req)||(!customerApi&&!['/','/customer'].includes(path)))return {};
 const raw=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(CUSTOMER_COOKIE+'='))?.slice(CUSTOMER_COOKIE.length+1);
 if(raw&&raw.length<1000){
  try{
   const [id,exp,sig]=raw.split('.');
   if(/^[a-f0-9]{64}$/.test(id)&&/^\d{13}$/.test(exp)&&/^[a-f0-9]{64}$/.test(sig)&&Number(exp)>Date.now()){
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(operatorSecret(env)),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    const bytes=Uint8Array.from(sig.match(/../g),x=>parseInt(x,16));
    if(await crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode('customer-session-v1|'+id+'|'+exp))){customerSubjects.set(req,'guest:'+id);return {};}
   }
  }catch{}
 }
 if(customerApi)return {response:json({error:'이 기기의 이용 시간이 만료되었습니다. 앱을 다시 열어 주세요.'},401)};
 const id=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const exp=String(Date.now()+7*24*60*60*1000),sig=await operatorHmac(env,'customer-session-v1|'+id+'|'+exp);
 customerSubjects.set(req,'guest:'+id);
 return {cookie:`${CUSTOMER_COOKIE}=${id}.${exp}.${sig}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800`};
}
async function readConsultRecord(object,env,key){
 if(!object)return null;
 const value=await object.json();
 return value?.encryptedRecord?JSON.parse(await coverageCrypt(env,key,'consult-record',value.encryptedRecord,true)):value;
}
async function writeConsultRecord(env,key,record,metadata){
 const encryptedRecord=await coverageCrypt(env,key,'consult-record',JSON.stringify(record));
 await env.BUCKET.put(key,JSON.stringify({encryptedRecord}),{httpMetadata:{contentType:'application/json'},customMetadata:metadata});
}
