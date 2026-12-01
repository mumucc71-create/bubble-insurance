const WORK_INSURERS=[['lotte','롯데손해보험'],['samsung','삼성화재'],['meritz','메리츠화재'],['db','DB손해보험'],['kb','KB손해보험'],['hyundai','현대해상'],['hanwha','한화손해보험'],['heungkuk','흥국화재'],['hana','하나손해보험']];
function deviceInsurers(d){return d.deviceId==='home-laptop'?[...new Set([...(d.insurerIds||[]),...WORK_INSURERS.map(x=>x[0])])]:d.insurerIds||[];}
// Identity headers are supplied and sanitized by Sites dispatch. Never use customer form values here.
const ADMIN_PREFIX='/api/admin/v1/operator-login';
const PHONE_PREFIX='/api/phone/v1/operator-login';
const BOT_PREFIX='/api/bot/v1/operator-login';
const adminJson=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
class OperatorError extends Error{constructor(status,message){super(message);this.status=status;}}
const operatorFail=(status,message)=>{throw new OperatorError(status,message);};
const configJson=(value,fallback)=>{try{return JSON.parse(value||'');}catch{return fallback;}};
function adminIds(env){const value=configJson(env.ADMIN_ACCOUNT_IDS,[]);return Array.isArray(value)?value.filter(x=>typeof x==='string'&&x):[];}
function operatorPrincipal(req){return req.headers.get('oai-authenticated-user-id')||null;}
function isOperatorAdmin(req,env){const id=operatorPrincipal(req);return !!id&&adminIds(env).includes(id);}
function requireOperatorAdmin(req,env){const id=operatorPrincipal(req);if(!id)operatorFail(401,'로그인이 필요합니다.');if(!adminIds(env).includes(id))operatorFail(403,'관리자 권한이 없습니다.');return id;}
function equalSecret(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function operatorSecret(env){if(!env.OPERATOR_LOGIN_SECRET||env.OPERATOR_LOGIN_SECRET.length<32)operatorFail(503,'관리자 연결 설정이 필요합니다.');return env.OPERATOR_LOGIN_SECRET;}
async function operatorHmac(env,text){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(operatorSecret(env)),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function operatorCsrf(env,subject,slot=Math.floor(Date.now()/1800000)){return `${slot}.${await operatorHmac(env,JSON.stringify(['csrf',subject,slot]))}`;}
async function checkOperatorCsrf(req,env,subject){
 if(req.headers.get('Origin')!==new URL(req.url).origin)operatorFail(403,'요청 출처가 일치하지 않습니다.');
 const token=req.headers.get('X-CSRF-Token')||'',slot=Math.floor(Date.now()/1800000);
 if(!equalSecret(token,await operatorCsrf(env,subject,slot))&&!equalSecret(token,await operatorCsrf(env,subject,slot-1)))operatorFail(403,'화면을 새로 열고 다시 시도해 주세요.');
}
function effectiveOperatorPolicies(env){
 const shared=configJson(env.OPERATOR_LOGIN_PROVIDERS,{})||{};
 const separate=configJson(env.LOTTE_OPERATOR_LOGIN_PROVIDER,null);
 const valid=separate?.inspected===true&&separate.codeAlphabet==='digits'&&Array.isArray(separate.codeLengths)&&separate.codeLengths.includes(6)&&separate.codeLengths.every(n=>Number.isInteger(n)&&n>=4&&n<=12)&&Number.isInteger(separate.validitySeconds)&&separate.validitySeconds>=1&&separate.validitySeconds<=180;
 return {...shared,lotte:valid?separate:{inspected:false}};
}
function providerPolicy(env,insurerId){
 const policy=effectiveOperatorPolicies(env);
 const p=policy[insurerId];
 if(!p||p.inspected!==true||!Array.isArray(p.codeLengths)||!p.codeLengths.length||!p.codeLengths.every(n=>Number.isInteger(n)&&n>=4&&n<=12)||!['digits','alphanumeric'].includes(p.codeAlphabet)||!Number.isInteger(p.validitySeconds)||p.validitySeconds<1||p.validitySeconds>180)operatorFail(409,'이 보험사의 실제 인증 화면 연결을 먼저 확인해야 합니다.');
 return p;
}
async function operatorPhone(req,env){
 const token=(req.headers.get('Authorization')||'').match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1];if(!token)operatorFail(401,'휴대폰 연결이 필요합니다.');
 const phone=await operatorDb(env).prepare('SELECT * FROM operator_phones WHERE token_hash=? AND active=1').bind(await hash(token)).first();
 if(!phone||!adminIds(env).includes(phone.owner_subject))operatorFail(403,'휴대폰 연결을 다시 등록해 주세요.');
 return phone;
}
async function operatorDevice(req,env){
 const token=(req.headers.get('Authorization')||'').match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1];if(!token)operatorFail(401,'봇 인증이 필요합니다.');
 const digest=await hash(token),devices=configJson(env.OPERATOR_LOGIN_DEVICES,[]);
 const device=Array.isArray(devices)?devices.find(d=>d.active===true&&equalSecret(d.tokenSha256,digest)):null;
 if(!device||!adminIds(env).includes(device.ownerSubject))operatorFail(403,'등록된 노트북이 아닙니다.');
 return {...device,insurerIds:deviceInsurers(device)};
}
const safeIdentifier=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
async function operatorBody(req){if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))operatorFail(415,'JSON 요청이 필요합니다.');const text=await req.text();if(text.length>4096)operatorFail(413,'요청이 너무 큽니다.');try{const body=JSON.parse(text);if(body&&typeof body==='object'&&!Array.isArray(body))return body;}catch{}operatorFail(400,'요청 형식을 확인해 주세요.');}
function operatorDb(env){if(!env.DB)operatorFail(503,'관리자 저장소 연결이 필요합니다.');return env.DB;}
async function expireOperatorCodes(db,now){await db.prepare("UPDATE operator_login_challenges SET state=CASE WHEN state='claimed' THEN 'interrupted' ELSE 'expired' END,code_cipher=NULL,code_signature=NULL,updated_at=? WHERE expires_at<=? AND state IN ('waiting','queued','claimed')").bind(now,now).run();}
async function operatorRow(db,id){return db.prepare('SELECT * FROM operator_login_challenges WHERE challenge_id=?').bind(id).first();}
function bindOperatorDevice(row,device,input){if(!row||row.owner_subject!==device.ownerSubject||row.device_id!==device.deviceId||input.deviceId!==device.deviceId||!device.insurerIds?.includes(row.insurer_id))operatorFail(404,'로그인 요청을 찾을 수 없습니다.');}
function checkBinding(row,input){if(row.insurer_id!==input.insurerId||row.login_session_id!==input.loginSessionId)operatorFail(409,'보험사 또는 로그인 요청이 일치하지 않습니다.');}
const codeContext=row=>JSON.stringify([row.challenge_id,row.owner_subject,row.device_id,row.insurer_id,row.login_session_id,row.expires_at]);
async function codeKey(env){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(operatorSecret(env))),{name:'AES-GCM'},false,['encrypt','decrypt']);}
const toBase64=bytes=>btoa(String.fromCharCode(...bytes));
const fromBase64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function encryptOperatorCode(env,row,code){const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(codeContext(row))},await codeKey(env),new TextEncoder().encode(code));return `${toBase64(iv)}.${toBase64(new Uint8Array(encrypted))}`;}
async function decryptOperatorCode(env,row){const [iv,cipher]=row.code_cipher.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(iv),additionalData:new TextEncoder().encode(codeContext(row))},await codeKey(env),fromBase64(cipher)));}
const operatorMetadata=row=>({challengeId:row.challenge_id,deviceId:row.device_id,insurerId:row.insurer_id,loginSessionId:row.login_session_id,purpose:row.purpose,expiresAt:new Date(row.expires_at).toISOString(),createdAt:new Date(row.created_at).toISOString(),state:row.state,deliveryId:row.delivery_id||null,loginConfirmed:false});
async function operatorLoginHandler(req,env){
 const path=new URL(req.url).pathname;
 if(path!=='/api/admin/session'&&!path.startsWith(ADMIN_PREFIX)&&!path.startsWith(BOT_PREFIX)&&!path.startsWith(PHONE_PREFIX)&&!path.startsWith('/admin/'))return null;
 try{
  if(path==='/api/admin/session'){
   if(req.method!=='GET')return adminJson({error:'허용되지 않는 요청입니다.'},405);
   const subject=operatorPrincipal(req);if(!subject)return adminJson({authenticated:false,isAdmin:false},401);
   const admin=isOperatorAdmin(req,env);
   if(admin){const db=operatorDb(env);await db.prepare("INSERT INTO operator_accounts(subject,role,updated_at) VALUES(?,'admin',?) ON CONFLICT(subject) DO UPDATE SET role='admin',updated_at=excluded.updated_at").bind(subject,Date.now()).run();}
   return adminJson({authenticated:true,isAdmin:admin,subject,csrfToken:admin?await operatorCsrf(env,subject):null});
  }
  if(path.startsWith('/admin/')){
   requireOperatorAdmin(req,env);if(req.method!=='GET')return adminJson({error:'허용되지 않는 요청입니다.'},405);
   const key=path==='/admin/work-login'?'/admin/index.html':path==='/admin/device-setup'?'/admin/device-setup.html':path;
   if(!['/admin/index.html','/admin/admin.js','/admin/admin.css','/admin/device-setup.html','/admin/device-setup.js','/admin/bubble-admin.apk','/admin/home-laptop-start-bot.zip','/admin/sms-bot-instructions.txt'].includes(key))return adminJson({error:'페이지를 찾을 수 없습니다.'},404);
   if(key==='/admin/sms-bot-instructions.txt')return new Response(ASSETS[key],{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
   if(key==='/admin/home-laptop-start-bot.zip')return new Response(fromBase64(ASSETS[key]),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename=home-laptop-start-bot.zip','Cache-Control':'no-store'}});
   if(key==='/admin/bubble-admin.apk')return new Response(fromBase64(ASSETS[key]),{headers:{'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename=AI-Insurance-Planner.apk','Cache-Control':'no-store'}});
   return new Response(ASSETS[key],{headers:{'Content-Type':key.endsWith('.js')?'text/javascript; charset=utf-8':key.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com"}});
  }
  const adminRoute=path.startsWith(ADMIN_PREFIX);
  const phone=path.startsWith(PHONE_PREFIX)?await operatorPhone(req,env):null;
  const subject=adminRoute?requireOperatorAdmin(req,env):phone?.owner_subject;
  const device=adminRoute||phone?null:await operatorDevice(req,env);
  const db=operatorDb(env),now=Date.now();
  await expireOperatorCodes(db,now);await smsSchema(db,now);
  if(adminRoute&&req.method!=='GET')await checkOperatorCsrf(req,env,subject);
  if(path===ADMIN_PREFIX+'/official-progress'||path===BOT_PREFIX+'/official-progress'){
   if(!adminRoute&&(device?.deviceId!=='home-laptop'||!device.insurerIds.includes('lotte')))operatorFail(403,'Device not authorized');
   await db.prepare('CREATE TABLE IF NOT EXISTS lotte_operator_progress(owner TEXT PRIMARY KEY, session TEXT NOT NULL, stage TEXT NOT NULL, reason TEXT NOT NULL, updated INTEGER NOT NULL)').run();
   const owner=adminRoute?subject:device.ownerSubject;
   if(req.method==='GET'){
    const last=await db.prepare('SELECT stage,reason,updated FROM lotte_operator_progress WHERE owner=?').bind(owner).first();
    return adminJson({last:last||null});
   }
   if(adminRoute||req.method!=='POST')operatorFail(405,'Method unavailable');
   const input=await operatorBody(req);
   if(!uuid(input.loginSessionId)||!['login','verification','signed_in','idle'].includes(input.stage)||!['','window_closed','expired','window_changed','browser_error'].includes(input.reason)||((input.stage==='idle')!==Boolean(input.reason)))operatorFail(400,'Invalid progress');
   await db.prepare('INSERT INTO lotte_operator_progress(owner,session,stage,reason,updated) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET session=excluded.session,stage=excluded.stage,reason=excluded.reason,updated=excluded.updated').bind(owner,input.loginSessionId,input.stage,input.reason,now).run();
   return adminJson({stage:input.stage,reason:input.reason});
  }
  const smsResponse=await smsConsentRoute(req,env,{path,db,now,adminRoute,subject,device});if(smsResponse)return smsResponse;
  if(path===ADMIN_PREFIX+'/phone-credentials'&&req.method==='POST'){
   const grant=configJson(env.OPERATOR_DEVICE_DELIVERY,{});

   const token=toBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
   const phoneId=crypto.randomUUID();
   await db.batch([db.prepare('UPDATE operator_phones SET active=0 WHERE owner_subject=?').bind(subject),db.prepare('INSERT INTO operator_phones(phone_id,owner_subject,token_hash,active,created_at) VALUES(?,?,?,1,?)').bind(phoneId,subject,await hash(token),now)]);
   return new Response(JSON.stringify({schemaVersion:1,kind:'bubble-admin-phone',baseUrl:env.CUSTOMER_ORIGIN,phoneId,headers:{Authorization:'Bearer '+token}}),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="bubble-phone-connection.json"','Cache-Control':'no-store'}});
  }
  if(phone&&path===PHONE_PREFIX+'/challenges'&&req.method==='GET'){
   const policy=effectiveOperatorPolicies(env).lotte;
   const rows=await db.prepare("SELECT * FROM operator_login_challenges WHERE owner_subject=? AND insurer_id='lotte' AND state IN ('waiting','queued','claimed','input_complete') AND expires_at>? ORDER BY created_at DESC LIMIT 5").bind(subject,now).all();
   const devices=configJson(env.OPERATOR_LOGIN_DEVICES,[]);
   return adminJson({serverTime:new Date(now).toISOString(),ready:policy?.inspected===true,sender:'15883344',codeLengths:policy?.codeLengths||[],codeAlphabet:policy?.codeAlphabet||null,challenges:rows.results.filter(r=>devices.some(d=>d.active&&d.ownerSubject===subject&&d.deviceId===r.device_id&&d.insurerIds?.includes('lotte'))).map(operatorMetadata)});
  }
  if(path===BOT_PREFIX+'/connection'&&['GET','POST'].includes(req.method)){
   if(req.method==='POST'){const input=await operatorBody(req);if(input.deviceId!==device.deviceId)operatorFail(409,'등록된 노트북과 일치하지 않습니다.');}
   const policies=effectiveOperatorPolicies(env);
   return adminJson({deviceId:device.deviceId,authenticated:true,manualEntrySupported:true,requestRegistrationPath:BOT_PREFIX+'/sms-intents',insurers:(device.insurerIds||[]).map(id=>({insurerId:id,ready:policies[id]?.inspected===true,
    ...(id==='lotte' && policies[id]?.inspected===true ? {
     inspected:true,
     codeAlphabet:policies[id].codeAlphabet,
     codeLengths:policies[id].codeLengths,
     validitySeconds:policies[id].validitySeconds
    } : {}),
    smsConsentProtocol:WORK_INSURERS.some(x=>x[0]===id)?'prepare-ready-dispatch-v1':null,readinessReason:policies[id]?.inspected===true?null:'LIVE_PAGE_OBSERVATION_REQUIRED'}))});
  }
  if(path===ADMIN_PREFIX+'/device-credentials/home-laptop'&&req.method==='POST'){
   const grant=configJson(env.OPERATOR_DEVICE_DELIVERY,null);
   if(!grant||grant.ownerSubject!==subject||grant.deviceId!=='home-laptop')operatorFail(404,'이 계정에 준비된 연결 파일이 없습니다.');
   if(!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now)operatorFail(410,'다운로드 기한이 지났습니다. 연결 파일을 다시 발급받아 주세요.');
   const deviceConfigs=configJson(env.OPERATOR_LOGIN_DEVICES,[]);
   const registered=deviceConfigs.find(d=>d.active===true&&d.deviceId===grant.deviceId&&d.ownerSubject===subject);
   if(!registered||!equalSecret(registered.tokenSha256,await hash(grant.bearerToken)))operatorFail(409,'유효한 기기 등록이 없습니다.');
   const result=await db.prepare('INSERT INTO operator_device_downloads(generation,device_id,owner_subject,downloaded_at) VALUES(?,?,?,?) ON CONFLICT(generation) DO NOTHING RETURNING generation').bind(grant.generation,grant.deviceId,subject,now).all();
   if(!result.results.length)operatorFail(409,'이미 내려받은 연결 파일입니다. 다운로드 폴더를 확인해 주세요. 파일을 잃어버렸다면 키를 재발급해야 합니다.');
   const configuration={schemaVersion:1,deviceId:grant.deviceId,baseUrl:env.CUSTOMER_ORIGIN,insurerIds:deviceInsurers(registered),headers:{Authorization:'Bearer '+grant.bearerToken},pollIntervalMs:2000,connectionPath:BOT_PREFIX+'/connection',challengePath:BOT_PREFIX+'/challenges',claimPath:BOT_PREFIX+'/claim',statusPath:BOT_PREFIX+'/status'};
   return new Response(JSON.stringify(configuration,null,2),{headers:{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="home-laptop-connection.json"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
  }
  if(path===ADMIN_PREFIX+'/challenges'&&req.method==='GET'){
   const rows=await db.prepare('SELECT challenge_id,owner_subject,device_id,insurer_id,login_session_id,purpose,expires_at,created_at,updated_at,state,delivery_id FROM operator_login_challenges WHERE owner_subject=? AND created_at>? ORDER BY created_at DESC LIMIT 100').bind(subject,now-86400000).all();
   const policy=effectiveOperatorPolicies(env);
   const insurers=[...new Set([...WORK_INSURERS.map(x=>x[0]),...Object.keys(policy)])].map(id=>({insurerId:id,name:policy[id]?.name||(WORK_INSURERS.find(x=>x[0]===id)?.[1]||id),connected:policy[id]?.inspected===true,codeAlphabet:policy[id]?.codeAlphabet||null,codeLengths:policy[id]?.codeLengths||[]}));
   return adminJson({challenges:rows.results.map(operatorMetadata),insurers,serverTime:new Date(now).toISOString(),pollIntervalMs:2000});
  }
  if(req.method!=='POST')return adminJson({error:'허용되지 않는 요청입니다.'},405);
  const input=await operatorBody(req);
  if(path===BOT_PREFIX+'/challenges'){
   if(input.deviceId!==device.deviceId||!uuid(input.challengeId)||!safeIdentifier(input.loginSessionId)||!safeIdentifier(input.insurerId)||input.purpose!=='operator_login'||!device.insurerIds?.includes(input.insurerId))operatorFail(400,'로그인 요청 정보를 확인해 주세요.');
   const policy=providerPolicy(env,input.insurerId),expires=typeof input.expiresAt==='string'?Date.parse(input.expiresAt):NaN;
   if(!Number.isFinite(expires)||expires<=now||expires>now+policy.validitySeconds*1000)operatorFail(400,'인증번호 유효 시간이 올바르지 않습니다.');
   const prior=await operatorRow(db,input.challengeId);
   if(prior){bindOperatorDevice(prior,device,input);checkBinding(prior,input);if(prior.expires_at!==expires)operatorFail(409,'이미 사용한 요청 번호입니다.');return adminJson(operatorMetadata(prior));}
   await db.batch([
    db.prepare("UPDATE operator_login_challenges SET state='interrupted',code_cipher=NULL,code_signature=NULL,updated_at=? WHERE owner_subject=? AND device_id=? AND insurer_id=? AND state IN ('waiting','queued','claimed')").bind(now,device.ownerSubject,device.deviceId,input.insurerId),
    db.prepare("INSERT INTO operator_login_challenges(challenge_id,owner_subject,device_id,insurer_id,login_session_id,purpose,expires_at,created_at,updated_at,state) VALUES(?,?,?,?,?,'operator_login',?,?,?,'waiting')").bind(input.challengeId,device.ownerSubject,device.deviceId,input.insurerId,input.loginSessionId,expires,now,now)
   ]);
   return adminJson(operatorMetadata(await operatorRow(db,input.challengeId)),201);
  }
  const codeMatch=path.match(/^\/api\/(?:admin|phone)\/v1\/operator-login\/challenges\/([A-Za-z0-9_-]+)\/code$/);
  if(codeMatch){
   const row=await operatorRow(db,codeMatch[1]);if(!row||row.owner_subject!==subject)operatorFail(404,'로그인 요청을 찾을 수 없습니다.');
   const configuredDevices=configJson(env.OPERATOR_LOGIN_DEVICES,[]);
   if(!configuredDevices.some(d=>d.active===true&&d.deviceId===row.device_id&&d.ownerSubject===subject&&deviceInsurers(d).includes(row.insurer_id)))operatorFail(409,'노트북 연결이 해제되었습니다.');
   if(phone){
    if(row.insurer_id!=='lotte'||input.sender!=='15883344')operatorFail(400,'롯데 인증문자만 연결할 수 있습니다.');
    if(!Number.isSafeInteger(input.receivedAt)||input.receivedAt<row.created_at||input.receivedAt>now+5000||input.receivedAt>=row.expires_at)operatorFail(409,'이번 로그인 요청 이후 도착한 문자만 사용할 수 있습니다.');
   }
   await guardSmsDelivery(req,env,row,input,now);
   const policy=await observedChallengePolicy(env,row);
   if(!uuid(input.deliveryId)||req.headers.get('Idempotency-Key')!==input.deliveryId)operatorFail(400,'전달 번호가 올바르지 않습니다.');
   const code=input.code;
   if(typeof code!=='string'||!policy.codeLengths.includes(code.length)||!(policy.codeAlphabet==='digits'?/^[0-9]+$/:/^[A-Za-z0-9]+$/).test(code))operatorFail(400,'보험사에서 안내한 인증번호 형식을 확인해 주세요.');
   if(row.expires_at<=now||['expired','interrupted'].includes(row.state))operatorFail(410,'만료되거나 중단된 요청입니다. 새 인증 요청이 필요합니다.');
   const signature=await operatorHmac(env,JSON.stringify(['delivery',row.challenge_id,input.deliveryId,code]));
   if(row.delivery_id===input.deliveryId){if(row.state==='queued'&&!equalSecret(row.code_signature,signature))operatorFail(409,'같은 전달 번호로 내용을 바꿀 수 없습니다.');return adminJson({deliveryId:row.delivery_id,state:row.state});}
   if(row.state!=='waiting')operatorFail(409,'이미 전달한 요청입니다. 새 인증 요청을 받아 주세요.');
   const cipher=await encryptOperatorCode(env,row,code);
   const updated=await db.prepare("UPDATE operator_login_challenges SET state='queued',delivery_id=?,code_cipher=?,code_signature=?,updated_at=? WHERE challenge_id=? AND owner_subject=? AND state='waiting' AND expires_at>?").bind(input.deliveryId,cipher,signature,now,row.challenge_id,subject,Date.now()).run();
   if(updated.meta.changes!==1)operatorFail(409,'요청 상태가 변경되었습니다. 다시 확인해 주세요.');
   return adminJson({deliveryId:input.deliveryId,state:'queued'},202);
  }
  if(path===BOT_PREFIX+'/claim'){
   const row=await operatorRow(db,input.challengeId);bindOperatorDevice(row,device,input);checkBinding(row,input);await observedChallengePolicy(env,row);
   // D1 batch is a transaction. Only the request that consumes the queued row receives its ciphertext.
   const results=await db.batch([
    db.prepare("SELECT * FROM operator_login_challenges WHERE challenge_id=? AND owner_subject=? AND device_id=? AND state='queued' AND expires_at>?").bind(row.challenge_id,device.ownerSubject,device.deviceId,now),
    db.prepare("UPDATE operator_login_challenges SET state='claimed',code_cipher=NULL,code_signature=NULL,claimed_at=?,updated_at=? WHERE challenge_id=? AND owner_subject=? AND device_id=? AND state='queued' AND expires_at>? RETURNING delivery_id").bind(now,now,row.challenge_id,device.ownerSubject,device.deviceId,now)
   ]);
   const consumed=results[0].results[0];if(!consumed||!results[1].results.length)return adminJson({});
   if(consumed.expires_at<=Date.now())return adminJson({});
   const code=await decryptOperatorCode(env,consumed);
   return adminJson({deliveryId:consumed.delivery_id,challengeId:consumed.challenge_id,insurerId:consumed.insurer_id,loginSessionId:consumed.login_session_id,expiresAt:new Date(consumed.expires_at).toISOString(),code});
  }
  if(path===BOT_PREFIX+'/status'){
   const row=await operatorRow(db,input.challengeId);bindOperatorDevice(row,device,input);
   if(!['input_complete','expired','interrupted'].includes(input.status))operatorFail(400,'지원하지 않는 상태입니다.');
   if(row.delivery_id!==input.deliveryId)operatorFail(409,'전달 번호가 일치하지 않습니다.');
   if(row.state===input.status)return adminJson({});
   if(row.state!=='claimed')operatorFail(409,'전달 상태를 확인해 주세요.');
   await db.prepare("UPDATE operator_login_challenges SET state=?,code_cipher=NULL,code_signature=NULL,updated_at=? WHERE challenge_id=? AND owner_subject=? AND device_id=? AND delivery_id=? AND state='claimed'").bind(input.status,now,row.challenge_id,device.ownerSubject,device.deviceId,input.deliveryId).run();
   await db.prepare("UPDATE operator_sms_intents SET state='finished' WHERE challenge_id=?").bind(row.challenge_id).run();
   return adminJson({});
  }
  return adminJson({error:'지원하지 않는 요청입니다.'},404);
 }catch(error){return adminJson({error:error instanceof OperatorError?error.message:'로그인 요청을 처리하지 못했습니다. 새로고침 후 상태를 확인해 주세요.'},error instanceof OperatorError?error.status:500);}
}
