const ASSETS={};
function verifiedWorkOrigin(id,value){
 const domains={lotte:['lotteins.co.kr'],samsung:['samsungfire.com'],meritz:['meritzfire.com'],db:['idbins.com'],kb:['kbinsure.co.kr'],hyundai:['hi.co.kr'],hanwha:['hwgeneralins.com'],heungkuk:['heungkukfire.co.kr'],hana:['hanainsure.co.kr']};
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.origin===value&&(domains[id]||[]).some(d=>u.hostname===d||u.hostname.endsWith('.'+d));}catch{return false;}
}
// A receive window is not an insurer OTP lifetime. OTP expiry comes from the live page.
const SMS_SCHEMA=`CREATE TABLE IF NOT EXISTS operator_sms_intents(
 intent_id TEXT PRIMARY KEY,owner_subject TEXT NOT NULL,device_id TEXT NOT NULL,
 insurer_id TEXT NOT NULL,login_session_id TEXT NOT NULL,state TEXT NOT NULL,
 client_id TEXT,ready_at INTEGER,lease_until INTEGER,dispatch_at INTEGER,
 challenge_id TEXT,created_at INTEGER NOT NULL,listen_until INTEGER NOT NULL,
 otp_expires INTEGER,expiry_source TEXT)`;
const smsMetadata=r=>({intentId:r.intent_id,deviceId:r.device_id,insurerId:r.insurer_id,
 loginSessionId:r.login_session_id,purpose:'operator_login',state:r.state,
 clientId:r.client_id,readyAt:r.ready_at,leaseUntil:r.lease_until,dispatchAt:r.dispatch_at,
 challengeId:r.challenge_id,listenUntil:r.listen_until,expiresAt:r.otp_expires});
async function smsSchema(db,now){
 await db.prepare(SMS_SCHEMA).run();
 await db.prepare('CREATE TABLE IF NOT EXISTS operator_code_formats(intent_id TEXT PRIMARY KEY,code_length INTEGER NOT NULL)').run();
 await db.prepare("UPDATE operator_sms_intents SET state='expired' WHERE listen_until<=? AND state IN ('preparing','listening','dispatched','waiting')").bind(now).run();
}
async function observedChallengePolicy(env,row){
 const r=await operatorDb(env).prepare('SELECT * FROM operator_sms_intents WHERE challenge_id=?').bind(row.challenge_id).first();
 if(r){
  const matchingDeadline=r.expiry_source==='provider_response'?r.otp_expires===null&&r.listen_until===row.expires_at:r.expiry_source==='page_countdown'&&r.otp_expires===row.expires_at;
  if(r.owner_subject!==row.owner_subject||r.device_id!==row.device_id||r.login_session_id!==row.login_session_id||r.insurer_id!==row.insurer_id||!matchingDeadline)operatorFail(409,'인증 화면 확인 정보가 일치하지 않습니다.');
  const format=await operatorDb(env).prepare('SELECT code_length FROM operator_code_formats WHERE intent_id=?').bind(r.intent_id).first();
  return {codeLengths:[format?.code_length||6],codeAlphabet:'digits'};
 }
 return providerPolicy(env,row.insurer_id);
}
async function smsConsentRoute(req,env,ctx){
 const {path,db,now,adminRoute,subject,device}=ctx;
 if(!path.includes('/sms-intents')&&!(path===BOT_PREFIX+'/challenges'&&req.method==='POST'))return null;
 let input=req.method==='POST'?await operatorBody(req.clone()):null;
 if(path===BOT_PREFIX+'/challenges'&&!input.smsIntentId)return null;
 const prefix=adminRoute?ADMIN_PREFIX:BOT_PREFIX;
 if(!adminRoute&&!device)operatorFail(403,'관리자 로그인이 필요합니다.');
 if(path===prefix+'/sms-intents'&&req.method==='GET'&&adminRoute){
  if(new URL(req.url).searchParams.get('delivery')!=='manual')return adminJson({serverTime:now,intents:[],deliveryMode:'manual_entry'});
  const rows=await db.prepare("SELECT * FROM operator_sms_intents WHERE owner_subject=? AND state IN ('preparing','listening','dispatched','waiting') AND listen_until>? ORDER BY created_at DESC").bind(subject,now).all();
  return adminJson({serverTime:now,intents:rows.results.map(smsMetadata)});
 }
 if(path===BOT_PREFIX+'/sms-intents'&&req.method==='POST'){
  if(input.deviceId!==device.deviceId||device.deviceId!=='home-laptop'||!device.insurerIds?.includes(input.insurerId)||!WORK_INSURERS.some(x=>x[0]===input.insurerId)||input.purpose!=='operator_login'||!uuid(input.intentId)||!safeIdentifier(input.loginSessionId))operatorFail(400,'업무 로그인 요청을 확인해 주세요.');
  if(!verifiedWorkOrigin(input.insurerId,input.observation?.origin)||input.observation?.purpose!=='operator_login'||!Number.isInteger(input.observation?.codeLength)||input.observation.codeLength<4||input.observation.codeLength>12)operatorFail(409,'현재 보험사 업무 로그인 화면 확인이 필요합니다.');
  const prior=await db.prepare('SELECT * FROM operator_sms_intents WHERE intent_id=?').bind(input.intentId).first();
  if(prior){if(prior.owner_subject!==device.ownerSubject||prior.device_id!==device.deviceId||prior.login_session_id!==input.loginSessionId||prior.insurer_id!==input.insurerId)operatorFail(409,'이미 사용된 요청입니다.');return adminJson({serverTime:now,...smsMetadata(prior)});}
  // Only one work-login SMS per insurer may be in flight for an owner.
  const created=await db.prepare("INSERT INTO operator_sms_intents(intent_id,owner_subject,device_id,insurer_id,login_session_id,state,created_at,listen_until) SELECT ?,?,?,?,?,'preparing',?,? WHERE NOT EXISTS(SELECT 1 FROM operator_sms_intents WHERE owner_subject=? AND insurer_id=? AND state IN ('preparing','listening','dispatched','waiting') AND listen_until>?) RETURNING *")
   .bind(input.intentId,device.ownerSubject,device.deviceId,input.insurerId,input.loginSessionId,now,now+300000,device.ownerSubject,input.insurerId,now).first();
  if(!created)operatorFail(409,'다른 업무 로그인 인증이 진행 중입니다.');
  await db.prepare("UPDATE operator_login_challenges SET state='interrupted',code_cipher=NULL,code_signature=NULL,updated_at=? WHERE owner_subject=? AND device_id=? AND insurer_id=? AND state IN ('waiting','queued','claimed')").bind(now,device.ownerSubject,device.deviceId,input.insurerId).run();
  await db.prepare('INSERT INTO operator_code_formats(intent_id,code_length) VALUES(?,?)').bind(input.intentId,input.observation.codeLength).run();
  return adminJson({serverTime:now,...smsMetadata(created)},201);
 }
 const m=path.match(/^\/api\/(admin|bot)\/v1\/operator-login\/sms-intents\/([0-9a-f-]{36})(?:\/(ready|dispatch|cancel))?$/i);
 if(m){
  const r=await db.prepare('SELECT * FROM operator_sms_intents WHERE intent_id=?').bind(m[2]).first();
  if(!r||(adminRoute?r.owner_subject!==subject:r.owner_subject!==device.ownerSubject||r.device_id!==device.deviceId||!device.insurerIds?.includes(r.insurer_id)))operatorFail(404,'로그인 요청이 없습니다.');
  if(!m[3]&&(req.method==='GET'||(!adminRoute&&req.method==='POST'))){if(req.method==='POST'&&input.deviceId!==r.device_id)operatorFail(409,'등록된 노트북과 일치하지 않습니다.');return adminJson({serverTime:now,...smsMetadata(r)});}
  if(req.method!=='POST')operatorFail(405,'허용되지 않는 요청입니다.');
  if(input.deviceId!==r.device_id||input.insurerId!==r.insurer_id||input.loginSessionId!==r.login_session_id)operatorFail(409,'로그인 요청이 일치하지 않습니다.');
  if(m[3]==='cancel'){
   if(adminRoute&&r.client_id&&input.clientId!==r.client_id)operatorFail(409,'휴대폰이 일치하지 않습니다.');
   await db.batch([db.prepare("UPDATE operator_sms_intents SET state='cancelled' WHERE intent_id=?").bind(r.intent_id),db.prepare("UPDATE operator_login_challenges SET state='interrupted',code_cipher=NULL,code_signature=NULL WHERE challenge_id=? AND state IN ('waiting','queued','claimed')").bind(r.challenge_id)]);
   return adminJson({state:'cancelled'});
  }
  if(r.listen_until<=now)operatorFail(410,'문자 수신 시간이 만료되었습니다.');
  if(m[3]==='ready'&&adminRoute){
   if(input.source!=='manual_entry')operatorFail(409,'인증번호를 직접 입력해 주세요.');
   if(!uuid(input.clientId)||!['preparing','listening','dispatched','waiting'].includes(r.state))operatorFail(409,'문자 수신 상태를 확인해 주세요.');
   const out=await db.prepare("UPDATE operator_sms_intents SET state=CASE WHEN state='preparing' THEN 'listening' ELSE state END,client_id=?,ready_at=COALESCE(ready_at,?),lease_until=? WHERE intent_id=? AND (client_id IS NULL OR client_id=? OR lease_until<=?) RETURNING *").bind(input.clientId,now,now+15000,r.intent_id,input.clientId,now).first();
   if(!out)operatorFail(409,'다른 휴대폰이 수신 중입니다.');
   return adminJson({serverTime:now,...smsMetadata(out)});
  }
  if(m[3]==='dispatch'&&!adminRoute){
   // Retry cannot grant permission for a second SMS send.
   const out=await db.prepare("UPDATE operator_sms_intents SET state='dispatched',dispatch_at=? WHERE intent_id=? AND state='listening' AND lease_until>? AND listen_until>? RETURNING *").bind(now,r.intent_id,now,now+10000).first();
   if(!out)operatorFail(409,'휴대폰 수신 준비 또는 발송 상태를 확인해 주세요.');
   return adminJson({serverTime:now,sendPermit:true,...smsMetadata(out)});
  }
  operatorFail(405,'허용되지 않는 요청입니다.');
 }
 if(path===BOT_PREFIX+'/challenges'&&input.smsIntentId){
  const r=await db.prepare('SELECT * FROM operator_sms_intents WHERE intent_id=?').bind(input.smsIntentId).first();
  if(!r||r.owner_subject!==device.ownerSubject||r.device_id!==device.deviceId||input.deviceId!==r.device_id||input.insurerId!==r.insurer_id||input.loginSessionId!==r.login_session_id||input.purpose!=='operator_login')operatorFail(409,'로그인 요청이 일치하지 않습니다.');
  const old=await operatorRow(db,input.challengeId);
  if(old&&r.challenge_id===old.challenge_id){bindOperatorDevice(old,device,input);checkBinding(old,input);return adminJson(operatorMetadata(old));}
  const providerResponse=r.insurer_id==='lotte'&&input.expirySource==='provider_response'&&input.sendAccepted===true&&input.inputEnabled===true&&input.remainingMs===undefined;
  if(r.state!=='dispatched'||r.listen_until<=now||r.lease_until<=now||!uuid(input.challengeId)||(!providerResponse&&(input.expirySource!=='page_countdown'||!Number.isSafeInteger(input.remainingMs)||input.remainingMs<=0))||!Number.isSafeInteger(input.observedAt)||input.observedAt<r.dispatch_at||input.observedAt>now+2000||now-input.observedAt>10000)operatorFail(409,'실제 인증 화면의 남은 시간을 확인해 주세요.');
  // Without an insurer deadline this timestamp limits only app delivery.
  const expires=providerResponse?r.listen_until:input.observedAt+input.remainingMs;
  if(!Number.isSafeInteger(expires)||expires<=now)operatorFail(410,'인증 시간이 만료되었습니다.');
  // Listening is capped by Google Consent's window, independently of provider validity.
  const end=Math.min(r.listen_until,expires);
  const saved=await db.batch([
   db.prepare("UPDATE operator_sms_intents SET state='waiting',challenge_id=?,otp_expires=?,listen_until=?,expiry_source=? WHERE intent_id=? AND state='dispatched' RETURNING intent_id").bind(input.challengeId,providerResponse?null:expires,end,input.expirySource,r.intent_id),
   db.prepare("INSERT INTO operator_login_challenges(challenge_id,owner_subject,device_id,insurer_id,login_session_id,purpose,expires_at,created_at,updated_at,state) SELECT ?,?,?,?,?,'operator_login',?,?,?,'waiting' WHERE EXISTS(SELECT 1 FROM operator_sms_intents WHERE intent_id=? AND challenge_id=?) AND NOT EXISTS(SELECT 1 FROM operator_login_challenges WHERE challenge_id=?)").bind(input.challengeId,device.ownerSubject,r.device_id,r.insurer_id,r.login_session_id,expires,r.dispatch_at,now,r.intent_id,input.challengeId,input.challengeId)
  ]);
  if(!saved[0].results.length||saved[1].meta.changes!==1)operatorFail(409,'이미 등록된 인증 요청입니다.');
  return adminJson(operatorMetadata(await operatorRow(db,input.challengeId)),201);
 }
 return null;
}
async function guardSmsDelivery(req,env,row,input,now){
 const db=operatorDb(env),r=await db.prepare('SELECT * FROM operator_sms_intents WHERE challenge_id=?').bind(row.challenge_id).first();
 if(!r)return;
 if(!req.url.includes('/api/admin/'))operatorFail(403,'관리자 앱에서만 전달할 수 있습니다.');
 if(input.smsIntentId!==r.intent_id||input.clientId!==r.client_id||input.deviceId!==r.device_id||input.insurerId!==r.insurer_id||input.loginSessionId!==r.login_session_id||input.source!=='manual_entry'||input.purpose!=='operator_login')operatorFail(409,'문자와 업무 로그인 요청이 일치하지 않습니다.');
 if(r.state!=='waiting'||r.lease_until<=now||r.listen_until<=now)operatorFail(410,'이번 요청의 새 인증문자만 전달할 수 있습니다.');
}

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

// Owner's manually entered values, shared between their phone and laptop.
// This is a saved input, not proof of provider validity or login success.
const manualCipherRow=r=>({challenge_id:r.revision,owner_subject:r.owner_subject,device_id:'home-laptop',insurer_id:r.insurer_id,login_session_id:'manual-input',expires_at:0,code_cipher:r.cipher});
async function manualInputHandler(req,env){
 const path=new URL(req.url).pathname,admin=path==='/api/admin/v1/operator-login/manual-inputs',bot=path==='/api/bot/v1/operator-login/manual-inputs';if(!admin&&!bot)return null;
 try{
  const device=bot?await operatorDevice(req,env):null,owner=admin?requireOperatorAdmin(req,env):device.ownerSubject,db=operatorDb(env);
  if(admin&&req.method!=='GET')await checkOperatorCsrf(req,env,owner);
  await db.prepare('CREATE TABLE IF NOT EXISTS operator_manual_inputs(owner_subject TEXT NOT NULL,insurer_id TEXT NOT NULL,revision TEXT NOT NULL,cipher TEXT NOT NULL,confirmed INTEGER NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(owner_subject,insurer_id))').run();
  const view=async r=>({insurerId:r.insurer_id,revision:r.revision,code:await decryptOperatorCode(env,manualCipherRow(r)),confirmed:!!r.confirmed,updatedAt:r.updated_at,purpose:'operator_login',deviceId:'home-laptop'});
  if(req.method==='GET'){
   const rows=await db.prepare('SELECT * FROM operator_manual_inputs WHERE owner_subject=?').bind(owner).all();
   return adminJson({entries:await Promise.all(rows.results.filter(r=>admin||(device.deviceId==='home-laptop'&&device.insurerIds.includes(r.insurer_id)&&r.confirmed===1)).map(view))});
  }
  if(!admin||req.method!=='POST')operatorFail(405,'허용되지 않는 요청입니다.');
  const b=await operatorBody(req);if(!WORK_INSURERS.some(x=>x[0]===b.insurerId)||!uuid(b.revision)||(b.baseRevision!==null&&!uuid(b.baseRevision))||typeof b.code!=='string'||!/^\d{0,12}$/.test(b.code)||typeof b.confirmed!=='boolean'||(b.confirmed&&!/^\d{4,12}$/.test(b.code)))operatorFail(400,'입력 내용을 확인해 주세요.');
  const previous=await db.prepare('SELECT * FROM operator_manual_inputs WHERE owner_subject=? AND insurer_id=?').bind(owner,b.insurerId).first();
  if(previous?.revision===b.revision){const saved=await view(previous);if(saved.code!==b.code||saved.confirmed!==b.confirmed)operatorFail(409,'입력 기록이 변경되었습니다.');return adminJson(saved);}
  if((previous?.revision||null)!==b.baseRevision)operatorFail(409,'다른 화면에서 번호가 바뀌었습니다. 다시 입력해 주세요.');
  const row={owner_subject:owner,insurer_id:b.insurerId,revision:b.revision,updated_at:Date.now(),confirmed:b.confirmed?1:0};row.cipher=await encryptOperatorCode(env,manualCipherRow(row),b.code);
  const saved=await db.prepare('INSERT INTO operator_manual_inputs(owner_subject,insurer_id,revision,cipher,confirmed,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_subject,insurer_id) DO UPDATE SET revision=excluded.revision,cipher=excluded.cipher,confirmed=excluded.confirmed,updated_at=excluded.updated_at WHERE operator_manual_inputs.revision=? RETURNING revision').bind(owner,b.insurerId,row.revision,row.cipher,row.confirmed,row.updated_at,b.baseRevision).first();
  if(!saved)operatorFail(409,'다른 화면에서 번호가 바뀌었습니다. 다시 입력해 주세요.');return adminJson(await view(row));
 }catch(e){return adminJson({error:e instanceof OperatorError?e.message:'입력을 저장하지 못했습니다. 다시 눌러 주세요.'},e instanceof OperatorError?e.status:500);}
}

const WORK_ADMIN='/api/admin/v1/customer-work',WORK_BOT='/api/bot/v1/customer-work';
const workMeta=r=>({jobId:r.job_id,batchId:r.batch_id,insurerId:r.insurer_id,deviceId:r.device_id,state:r.state,createdAt:r.created_at,updatedAt:r.updated_at});
const workCipherRow=r=>({challenge_id:r.job_id,owner_subject:r.owner_subject,device_id:r.device_id,insurer_id:r.insurer_id,login_session_id:r.batch_id,expires_at:r.expires_at,code_cipher:r.payload});
async function customerWorkHandler(req,env){
 const path=new URL(req.url).pathname;if(!path.startsWith(WORK_ADMIN)&&!path.startsWith(WORK_BOT))return null;
 try{
  const admin=path.startsWith(WORK_ADMIN),subject=admin?requireOperatorAdmin(req,env):null,device=admin?null:await operatorDevice(req,env),db=operatorDb(env),now=Date.now();
  if(admin&&req.method!=='GET')await checkOperatorCsrf(req,env,subject);
  await db.prepare('CREATE TABLE IF NOT EXISTS admin_customer_batches(owner_subject TEXT NOT NULL,batch_id TEXT NOT NULL,signature TEXT NOT NULL,PRIMARY KEY(owner_subject,batch_id))').run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_customer_jobs(job_id TEXT PRIMARY KEY,batch_id TEXT NOT NULL,owner_subject TEXT NOT NULL,device_id TEXT NOT NULL,insurer_id TEXT NOT NULL,state TEXT NOT NULL,payload TEXT,signature TEXT NOT NULL,claim_id TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,UNIQUE(owner_subject,batch_id,insurer_id),UNIQUE(owner_subject,device_id,claim_id))`).run();
  await db.prepare("UPDATE admin_customer_jobs SET state='expired',payload=NULL,updated_at=? WHERE expires_at<=? AND state IN ('queued','processing')").bind(now,now).run();
  if(admin&&req.method==='GET'&&path===WORK_ADMIN){const rows=await db.prepare('SELECT * FROM admin_customer_jobs WHERE owner_subject=? ORDER BY created_at DESC LIMIT 60').bind(subject).all();return adminJson({jobs:rows.results.map(workMeta),insurers:WORK_INSURERS.map(([id,name])=>({id,name}))});}
  if(req.method!=='POST')operatorFail(405,'허용되지 않는 요청입니다.');
  const b=await operatorBody(req);
  if(admin&&path===WORK_ADMIN){
   if(!uuid(b.batchId)||b.deviceId!=='home-laptop'||!Array.isArray(b.insurerIds)||!b.insurerIds.length||b.insurerIds.length>9||new Set(b.insurerIds).size!==b.insurerIds.length||!b.insurerIds.every(id=>WORK_INSURERS.some(x=>x[0]===id)))operatorFail(400,'보험사를 선택해 주세요.');
   const d=configJson(env.OPERATOR_LOGIN_DEVICES,[]).find(d=>d.active===true&&d.ownerSubject===subject&&d.deviceId===b.deviceId);if(!d)operatorFail(409,'등록된 봇 연결이 없습니다.');
   const c=b.customer||{},customer={name:String(c.name||'').trim(),rrn:String(c.rrn||'').replace(/-/g,''),phone:String(c.phone||'').replace(/-/g,''),job:String(c.job||'').trim(),address:String(c.address||'').trim()};
   if(!customer.name||customer.name.length>60||!/^\d{13}$/.test(customer.rrn)||!/^0\d{8,10}$/.test(customer.phone)||!customer.job||customer.job.length>100||!customer.address||customer.address.length>300)operatorFail(400,'이름·주민번호·연락처·직업·주소를 확인해 주세요.');
   const signature=await operatorHmac(env,JSON.stringify([customer,[...b.insurerIds].sort()]));
   await db.prepare('INSERT INTO admin_customer_batches(owner_subject,batch_id,signature) VALUES(?,?,?) ON CONFLICT(owner_subject,batch_id) DO NOTHING').bind(subject,b.batchId,signature).run();
   const batch=await db.prepare('SELECT signature FROM admin_customer_batches WHERE owner_subject=? AND batch_id=?').bind(subject,b.batchId).first();if(batch.signature!==signature)operatorFail(409,'같은 전송 요청의 내용을 변경할 수 없습니다.');
   const prior=await db.prepare('SELECT * FROM admin_customer_jobs WHERE owner_subject=? AND batch_id=?').bind(subject,b.batchId).all();
   if(prior.results.length){if(prior.results.some(r=>r.signature!==signature))operatorFail(409,'같은 전송 요청의 내용을 변경할 수 없습니다.');return adminJson({jobs:prior.results.map(workMeta)});}
   const rows=[];for(const id of b.insurerIds){const r={job_id:crypto.randomUUID(),batch_id:b.batchId,owner_subject:subject,device_id:b.deviceId,insurer_id:id,state:'queued',created_at:now,updated_at:now,expires_at:now+86400000};r.payload=await encryptOperatorCode(env,workCipherRow(r),JSON.stringify(customer));rows.push(r);}
   await db.batch(rows.map(r=>db.prepare("INSERT INTO admin_customer_jobs(job_id,batch_id,owner_subject,device_id,insurer_id,state,payload,signature,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,'queued',?,?,?,?,?) ON CONFLICT(owner_subject,batch_id,insurer_id) DO NOTHING").bind(r.job_id,r.batch_id,subject,r.device_id,r.insurer_id,r.payload,signature,now,now,r.expires_at)));
   const saved=await db.prepare('SELECT * FROM admin_customer_jobs WHERE owner_subject=? AND batch_id=?').bind(subject,b.batchId).all();if(saved.results.some(r=>r.signature!==signature))operatorFail(409,'전송 요청이 중복되었습니다.');return adminJson({jobs:saved.results.map(workMeta)},202);
  }
  if(!admin&&path===WORK_BOT+'/claim'){
   if(b.deviceId!==device.deviceId||!uuid(b.claimId)||!Array.isArray(b.insurerIds)||!b.insurerIds.length||b.insurerIds.length>9||!b.insurerIds.every(id=>device.insurerIds.includes(id)&&WORK_INSURERS.some(x=>x[0]===id)))operatorFail(400,'봇이 처리할 보험사를 확인해 주세요.');
   let r=await db.prepare('SELECT * FROM admin_customer_jobs WHERE owner_subject=? AND device_id=? AND claim_id=?').bind(device.ownerSubject,device.deviceId,b.claimId).first();
   if(r&&!b.insurerIds.includes(r.insurer_id))operatorFail(409,'작업 보험사가 일치하지 않습니다.');
   if(!r){r=await db.prepare(`UPDATE admin_customer_jobs SET state='processing',claim_id=?,updated_at=? WHERE job_id=(SELECT job_id FROM admin_customer_jobs WHERE owner_subject=? AND device_id=? AND state='queued' AND expires_at>? AND insurer_id IN (${b.insurerIds.map(()=>'?').join(',')}) ORDER BY created_at LIMIT 1) AND state='queued' RETURNING *`).bind(b.claimId,now,device.ownerSubject,device.deviceId,now,...b.insurerIds).first();}
   if(!r||r.state!=='processing'||!r.payload)return adminJson({});
   return adminJson({...workMeta(r),claimId:r.claim_id,customer:JSON.parse(await decryptOperatorCode(env,workCipherRow(r)))});
  }
  if(!admin&&path===WORK_BOT+'/status'){
   if(b.deviceId!==device.deviceId||!uuid(b.jobId)||!uuid(b.claimId)||!['completed','failed'].includes(b.state))operatorFail(400,'작업 상태를 확인해 주세요.');
   const r=await db.prepare('SELECT * FROM admin_customer_jobs WHERE job_id=? AND owner_subject=? AND device_id=? AND insurer_id=? AND claim_id=?').bind(b.jobId,device.ownerSubject,device.deviceId,b.insurerId,b.claimId).first();if(!r||!device.insurerIds.includes(r.insurer_id))operatorFail(404,'작업을 찾을 수 없습니다.');
   if(r.state===b.state)return adminJson(workMeta(r));if(r.state!=='processing')operatorFail(409,'작업 상태가 변경되었습니다.');
   await db.prepare("UPDATE admin_customer_jobs SET state=?,payload=NULL,updated_at=? WHERE job_id=? AND state='processing'").bind(b.state,now,r.job_id).run();return adminJson({...workMeta(r),state:b.state});
  }
  operatorFail(404,'지원하지 않는 요청입니다.');
 }catch(e){return adminJson({error:e instanceof OperatorError?e.message:'전송 상태를 다시 확인해 주세요.'},e instanceof OperatorError?e.status:500);}
}

// Customer coverage consent/code flow. Separate from operator account authentication.
const COVERAGE_START_SCHEMA=`CREATE TABLE IF NOT EXISTS coverage_start_events (request_id TEXT PRIMARY KEY, stage TEXT NOT NULL, updated_at INTEGER NOT NULL)`;
const COVERAGE_SCHEMA=`CREATE TABLE IF NOT EXISTS coverage_requests (
 id TEXT PRIMARY KEY, subject TEXT NOT NULL, record_id TEXT NOT NULL, device_owner TEXT NOT NULL,
 device_id TEXT NOT NULL, state TEXT NOT NULL, payload_cipher TEXT, result_cipher TEXT,
 claim_id TEXT, challenge_id TEXT, code_cipher TEXT, code_expires INTEGER, code_attempts INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, error TEXT
)`;
async function coverageCrypt(env,id,purpose,value,decrypt=false){
 const aad=new TextEncoder().encode(JSON.stringify(['customer_coverage',id,purpose]));
 if(decrypt){const [iv,data]=value.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(iv),additionalData:aad},await codeKey(env),fromBase64(data)));}
 const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await codeKey(env),new TextEncoder().encode(value));return toBase64(iv)+'.'+toBase64(new Uint8Array(data));
}
async function coverageBody(req){if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))operatorFail(415,'JSON 요청이 필요합니다.');const text=await req.text();if(text.length>60000)operatorFail(413,'입력 내용이 너무 깁니다.');try{const b=JSON.parse(text);if(b&&typeof b==='object'&&!Array.isArray(b))return b;}catch{}operatorFail(400,'입력 내용을 확인해 주세요.');}
async function coverageView(env,row){const start=await operatorDb(env).prepare('SELECT stage,updated_at FROM coverage_start_events WHERE request_id=?').bind(row.id).first();const out={requestId:row.id,state:row.state,insurerId:'lotte',createdAt:new Date(row.created_at).toISOString(),expiresAt:new Date(row.expires_at).toISOString(),error:row.error||null};if(start){out.startStage=start.stage;out.startUpdatedAt=new Date(start.updated_at).toISOString();}if(row.state==='awaiting_code'){out.challengeId=row.challenge_id;out.codeExpiresAt=new Date(row.code_expires).toISOString();}if(row.state==='completed')out.result=JSON.parse(await coverageCrypt(env,row.id,'result',row.result_cipher,true));return out;}
function cleanCoverageResult(input){
 if(!input||!Array.isArray(input.policies)||input.policies.length>100)operatorFail(400,'보장분석 결과 형식을 확인해 주세요.');
 const text=(value,max=500)=>{if(typeof value!=='string'||value.length>max)operatorFail(400,'결과 텍스트를 확인해 주세요.');return value;};
 return {summary:text(input.summary||'',3000),policies:input.policies.map(p=>{
  if(!p||!Array.isArray(p.coverages)||p.coverages.length>100)operatorFail(400,'보장 항목을 확인해 주세요.');
  return {insurer:text(p.insurer,100),product:text(p.product,300),premium:text(p.premium||'',100),coverages:p.coverages.map(c=>({name:text(c.name,200),amount:text(c.amount||'',200),note:text(c.note||'',500)}))};
 })};
}
async function coverageHandler(req,env){
 const url=new URL(req.url),customer='/api/coverage',bot='/api/bot/v1/coverage';const isBot=url.pathname.startsWith(bot+'/');
 if(!isBot&&!url.pathname.startsWith(customer+'/'))return null;
 try{
  if(!['GET','POST'].includes(req.method))operatorFail(405,'허용되지 않는 요청입니다.');
  let subject,device;
  if(isBot){device=await operatorDevice(req,env);if(!device.insurerIds?.includes('lotte'))operatorFail(403,'롯데 연결 권한이 없습니다.');}
  else{subject=customerPrincipal(req);if(!subject)operatorFail(401,'로그인이 필요합니다.');if(req.method==='POST'&&req.headers.get('Origin')!==url.origin)operatorFail(403,'요청 출처가 일치하지 않습니다.');}
  const db=operatorDb(env),now=Date.now();await db.prepare(COVERAGE_SCHEMA).run();await db.prepare(COVERAGE_START_SCHEMA).run();
  await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS coverage_one_active ON coverage_requests(subject,record_id) WHERE state IN ('queued','processing','awaiting_code','code_queued','code_claimed')").run();
  await db.prepare("UPDATE coverage_requests SET state='expired',payload_cipher=NULL,code_cipher=NULL,error='확인 시간이 만료되었습니다. 다시 요청해 주세요.',updated_at=? WHERE (expires_at<=? AND state NOT IN ('completed','failed','expired')) OR (code_expires<=? AND state IN ('awaiting_code','code_queued'))").bind(now,now,now).run();
  const body=req.method==='POST'?await coverageBody(req):null;
  if(url.pathname===customer+'/requests'&&req.method==='POST'){
   if(body.consent!==true||body.identifierConsent!==true||body.consentVersion!=='lotte-coverage-v1'||!uuid(body.requestId))operatorFail(400,'보장분석 정보 제공 동의를 확인해 주세요.');
   const data=body.identity;if(!data||typeof data.name!=='string'||data.name.length>120||!/^\d{13}$/.test(String(data.rrnFront||'')+String(data.rrnBack||'')))operatorFail(400,'고객 정보를 확인해 주세요.');
   const recordId=await hash(subject+'|'+data.name.trim()+'|'+data.rrnFront+data.rrnBack);
   const existing=await db.prepare('SELECT * FROM coverage_requests WHERE id=?').bind(body.requestId).first();
   if(existing){if(existing.subject!==subject||existing.record_id!==recordId)operatorFail(409,'요청 정보가 일치하지 않습니다.');return adminJson(await coverageView(env,existing));}
   const devices=configJson(env.OPERATOR_LOGIN_DEVICES,[]).filter(d=>d.active===true&&d.deviceId==='home-laptop'&&d.insurerIds?.includes('lotte')&&adminIds(env).includes(d.ownerSubject));
   if(devices.length!==1)operatorFail(503,'담당 노트북 연결 설정이 필요합니다.');
   const object=await env.BUCKET?.get('consult/'+await hash(subject)+'/'+recordId);if(!object)operatorFail(404,'먼저 고객 정보를 저장해 주세요.');
   const record=await readConsultRecord(object,env,'consult/'+await hash(subject)+'/'+recordId),d=record.data;
   const payload={customer:{name:d.name,rrnFront:d.rrnFront,rrnBack:d.rrnBack,phone:d.phone},consent:{version:body.consentVersion,provider:'롯데손해보험',purpose:'고객등록 및 보장분석',agreedAt:new Date(now).toISOString(),identifierConsent:true}};
   const encrypted=await coverageCrypt(env,body.requestId,'customer',JSON.stringify(payload));
   await db.prepare("INSERT OR IGNORE INTO coverage_requests(id,subject,record_id,device_owner,device_id,state,payload_cipher,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,'queued',?,?,?,?)").bind(body.requestId,subject,recordId,devices[0].ownerSubject,devices[0].deviceId,encrypted,now,now,now+1800000).run();
   const row=await db.prepare("SELECT * FROM coverage_requests WHERE subject=? AND record_id=? AND state IN ('queued','processing','awaiting_code','code_queued','code_claimed') ORDER BY created_at DESC LIMIT 1").bind(subject,recordId).first();if(!row)operatorFail(409,'요청 상태를 다시 확인해 주세요.');return adminJson(await coverageView(env,row),201);
  }
  if(url.pathname===bot+'/claim'&&req.method==='POST'){
   if(!uuid(body.claimId))operatorFail(400,'작업 식별자가 필요합니다.');
   let row=await db.prepare("SELECT * FROM coverage_requests WHERE claim_id=? AND device_owner=? AND device_id=? AND state IN ('processing','awaiting_code','code_queued','code_claimed')").bind(body.claimId,device.ownerSubject,device.deviceId).first();
   if(!row)row=await db.prepare("UPDATE coverage_requests SET state='processing',claim_id=?,updated_at=? WHERE id=(SELECT id FROM coverage_requests WHERE state='queued' AND device_owner=? AND device_id=? ORDER BY created_at LIMIT 1) AND state='queued' AND NOT EXISTS (SELECT 1 FROM coverage_requests WHERE device_owner=? AND device_id=? AND state IN ('processing','awaiting_code','code_queued','code_claimed')) RETURNING *").bind(body.claimId,now,device.ownerSubject,device.deviceId,device.ownerSubject,device.deviceId).first();
   if(!row)return adminJson({request:null});
   return adminJson({request:{...(await coverageView(env,row)),claimId:row.claim_id,...JSON.parse(await coverageCrypt(env,row.id,'customer',row.payload_cipher,true))}});
  }
  const match=url.pathname.match(/^\/api\/(?:bot\/v1\/)?coverage\/requests\/([0-9a-f-]{36})(?:\/(code|challenge|code-claim|result|fail|start-status))?$/i);if(!match)operatorFail(404,'요청을 찾을 수 없습니다.');
  const row=await db.prepare('SELECT * FROM coverage_requests WHERE id=?').bind(match[1]).first();
  if(!row||(isBot?(row.device_owner!==device.ownerSubject||row.device_id!==device.deviceId||body?.claimId!==row.claim_id):row.subject!==subject))operatorFail(404,'요청을 찾을 수 없습니다.');
  const action=match[2];
  if(!isBot&&!action&&req.method==='GET')return adminJson(await coverageView(env,row));
  if(!isBot&&action==='code'&&req.method==='POST'){
   if(row.state!=='awaiting_code'||body.challengeId!==row.challenge_id||row.code_expires<=now)operatorFail(409,'유효한 인증 요청이 아닙니다.');
   if(!/^\d{6}$/.test(body.code||''))operatorFail(400,'숫자 6자리를 입력해 주세요.');
   const cipher=await coverageCrypt(env,row.id,'code:'+row.challenge_id,body.code);
   const updated=await db.prepare("UPDATE coverage_requests SET state='code_queued',code_cipher=?,updated_at=? WHERE id=? AND state='awaiting_code' AND challenge_id=? AND code_expires>? RETURNING id").bind(cipher,now,row.id,body.challengeId,now).first();if(!updated)operatorFail(409,'이미 전달했거나 만료된 인증 요청입니다.');return adminJson({state:'code_queued'});
  }
  if(!isBot||req.method!=='POST')operatorFail(405,'허용되지 않는 요청입니다.');
  if(action==='start-status'){
   const prior=await db.prepare('SELECT stage FROM coverage_start_events WHERE request_id=?').bind(row.id).first();
   if(prior&&prior.stage===body.stage)return adminJson({stage:prior.stage});
   if(row.state!=='processing'||!['opening','site_opened','open_failed'].includes(body.stage))operatorFail(409,'시작 상태를 확인해 주세요.');
   if((!prior&&body.stage!=='opening')||(prior&&prior.stage!=='opening'))operatorFail(409,'진행 순서가 일치하지 않습니다.');
   const updated=await db.prepare("INSERT INTO coverage_start_events(request_id,stage,updated_at) VALUES(?,?,?) ON CONFLICT(request_id) DO UPDATE SET stage=excluded.stage,updated_at=excluded.updated_at WHERE coverage_start_events.stage='opening' RETURNING stage").bind(row.id,body.stage,now).first();
   if(!updated)operatorFail(409,'시작 상태가 바뀌었습니다.');
   if(body.stage==='open_failed')await db.prepare("UPDATE coverage_requests SET state='failed',payload_cipher=NULL,code_cipher=NULL,error='담당 노트북에서 롯데 사이트에 접속하지 못했습니다.',updated_at=? WHERE id=? AND state='processing'").bind(now,row.id).run();
   return adminJson({stage:updated.stage});
  }
  if(action==='challenge'){
   if(!uuid(body.challengeId)||!['processing','code_claimed'].includes(row.state)||row.code_attempts>=5)operatorFail(409,'인증 요청을 생성할 수 없습니다.');
   const expires=Date.parse(body.expiresAt);if(!Number.isFinite(expires)||expires<=now||expires>now+600000||expires>row.expires_at)operatorFail(400,'실제 인증 유효 시간을 입력해 주세요.');
   const updated=await db.prepare("UPDATE coverage_requests SET state='awaiting_code',challenge_id=?,code_expires=?,code_cipher=NULL,code_attempts=code_attempts+1,updated_at=? WHERE id=? AND state=? RETURNING id").bind(body.challengeId,expires,now,row.id,row.state).first();if(!updated)operatorFail(409,'요청 상태가 바뀌었습니다.');return adminJson({state:'awaiting_code'});
  }
  if(action==='code-claim'){
   if(body.challengeId!==row.challenge_id)operatorFail(409,'인증 요청이 일치하지 않습니다.');
   const result=await db.batch([db.prepare("SELECT code_cipher FROM coverage_requests WHERE id=? AND state='code_queued' AND code_expires>?").bind(row.id,now),db.prepare("UPDATE coverage_requests SET state='code_claimed',code_cipher=NULL,updated_at=? WHERE id=? AND state='code_queued' AND code_expires>? RETURNING id").bind(now,row.id,now)]);
   if(!result[1].results.length)return adminJson({code:null});
   return adminJson({requestId:row.id,challengeId:row.challenge_id,code:await coverageCrypt(env,row.id,'code:'+row.challenge_id,result[0].results[0].code_cipher,true)});
  }
  if(action==='result'){
   if(!['processing','code_claimed'].includes(row.state))operatorFail(409,'결과를 등록할 수 없는 상태입니다.');
   const result=cleanCoverageResult(body.result),cipher=await coverageCrypt(env,row.id,'result',JSON.stringify(result));
   const updated=await db.prepare("UPDATE coverage_requests SET state='completed',result_cipher=?,payload_cipher=NULL,code_cipher=NULL,updated_at=? WHERE id=? AND state=? RETURNING id").bind(cipher,now,row.id,row.state).first();if(!updated)operatorFail(409,'요청 상태가 바뀌었습니다.');return adminJson({state:'completed'});
  }
  if(action==='fail'){
   if(['completed','expired','failed','queued'].includes(row.state))operatorFail(409,'작업 상태를 확인해 주세요.');
   await db.prepare("UPDATE coverage_requests SET state='failed',payload_cipher=NULL,code_cipher=NULL,error='보장분석을 완료하지 못했습니다. 담당자에게 확인해 주세요.',updated_at=? WHERE id=? AND state=?").bind(now,row.id,row.state).run();return adminJson({state:'failed'});
  }
  operatorFail(404,'지원하지 않는 요청입니다.');
 }catch(e){return adminJson({error:e instanceof OperatorError?e.message:'보장분석 연결을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'},e instanceof OperatorError?e.status:500);}
}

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

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function hash(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function applicationFetch(req,env){
 const url=new URL(req.url);
 if(url.pathname==='/manage'){
  if(req.method!=='GET')return json({error:'허용되지 않는 요청입니다.'},405);
  if(!operatorPrincipal(req))return new Response(null,{status:302,headers:{Location:'/signin-with-chatgpt?return_to=%2Fmanage','Cache-Control':'no-store'}});
  if(!isOperatorAdmin(req,env))return json({error:'관리자 전용 주소입니다.'},403);
  return new Response(null,{status:302,headers:{Location:'/admin/work-login','Cache-Control':'no-store'}});
 }
 if(url.pathname==='/customer')return new Response(ASSETS['/'],{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});

 const manualResponse=await manualInputHandler(req,env);if(manualResponse)return manualResponse;
 const workResponse=await customerWorkHandler(req,env);if(workResponse)return workResponse;
 const coverageResponse=await coverageHandler(req,env);if(coverageResponse)return coverageResponse;
 const operatorResponse=await operatorLoginHandler(req,env);if(operatorResponse)return operatorResponse;
 if(['/umbrella-check.png','/consultant.png','/protest-redacted.png'].includes(url.pathname))return new Response(Uint8Array.from(atob(ASSETS[url.pathname]),c=>c.charCodeAt(0)),{headers:{'Content-Type':url.pathname.endsWith('.jpg')?'image/jpeg':'image/png','Cache-Control':'no-cache'}});
 if(!url.pathname.startsWith('/api/')){const body=ASSETS[url.pathname];return body===undefined?new Response('Not found',{status:404}):new Response(body,{headers:{'Content-Type':url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':url.pathname.endsWith('.css')?'text/css; charset=utf-8':url.pathname.endsWith('.webmanifest')?'application/manifest+json':url.pathname.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8','Cache-Control':'no-store'}});}
 const user=customerPrincipal(req);
 if(!user)return json({error:'앱을 다시 열어 주세요.'},401);
 if(req.method!=='POST')return json({error:'허용되지 않는 요청입니다.'},405);
 if(req.headers.get('Origin')!==url.origin)return json({error:'요청 출처를 확인할 수 없습니다.'},403);
 if(!env.BUCKET)return json({error:'저장소 연결을 확인 중입니다. 잠시 후 다시 시도해 주세요.'},503);
 try{
 const text=await req.text();if(text.length>65000)return json({error:'입력 내용이 너무 깁니다.'},413);
 const input=JSON.parse(text);const prefix='consult/'+await hash(user)+'/';
 if(url.pathname==='/api/list'){
 const list=await env.BUCKET.list({prefix,limit:200,include:['customMetadata']});return json({items:list.objects.map(o=>({id:o.key.slice(prefix.length),...o.customMetadata})),truncated:list.truncated});
 }
 if(url.pathname==='/api/load'){
 if(!/^[a-f0-9]{64}$/.test(input.id||''))return json({error:'잘못된 내역입니다.'},400);
 const obj=await env.BUCKET.get(prefix+input.id);return obj?json(await readConsultRecord(obj,env,prefix+input.id)):json({error:'저장 내역이 없습니다.'},404);
 }
 const data=input.data;if(!data||typeof data!=='object'||Array.isArray(data))return json({error:'입력 내용을 확인해 주세요.'},400);
 const name=String(data.name||'').trim(),rrn=String(data.rrnFront||'')+String(data.rrnBack||'');
 if(!name||!/^\d{13}$/.test(rrn))return json({error:'이름과 주민등록번호 13자리를 먼저 입력해 주세요.'},400);
 const id=await hash(user+'|'+name+'|'+rrn),key=prefix+id;
 if(url.pathname==='/api/profile'){const obj=await env.BUCKET.get(key);return json({id,record:await readConsultRecord(obj,env,key)});}
 if(!['/api/register','/api/save','/api/send','/api/survey-submit'].includes(url.pathname))return json({error:'지원하지 않는 요청입니다.'},404);
 const old=await env.BUCKET.get(key),previous=old?await readConsultRecord(old,env,key):{};
 const surveySubmitting=url.pathname==='/api/survey-submit';if(surveySubmitting){const keys=['surveyTarget','surveyPeople','surveyRisks','surveyFamily','surveyCarer','surveyIncome','surveyHistory','surveyAccident','surveyExisting','surveyDirection','budget'];if(data.surveySubmitConsent!=='on'||data.surveyConsentVersion!=='survey-submit-v1')return json({error:'결과 제출 동의를 확인해 주세요.'},400);if(keys.some(k=>!data[k]||(Array.isArray(data[k])&&!data[k].length)))return json({error:'11개 질문에 답해 주세요.'},400);data.surveySubmittedAt=new Date().toISOString();}const sent=url.pathname==='/api/send';if(sent&&data.healthConfirmed!=='on')return json({error:'고지 내용을 확인하고 내용이 맞습니다를 체크해 주세요.'},400);const registering=url.pathname==='/api/register';const now=new Date().toISOString();
 if(registering){
 const basic=['name','rrnFront','rrnBack','phone','job','jobdetail','driving','address','height','weight','smoking','drinking','monthlyIncome'];
 const clean=Object.fromEntries(basic.filter(k=>Object.hasOwn(data,k)).map(k=>[k,data[k]]));
 const record={id,data:{...(previous.data||{}),...clean},step:1,removedBenefits:previous.removedBenefits||[],status:'임시저장',createdAt:previous.createdAt||now,registeredAt:previous.registeredAt||now,updatedAt:now,submittedAt:previous.submittedAt||null};
 await writeConsultRecord(env,key,record,{name,status:record.status,updatedAt:now});
 return json({id,record});
 }

 const record={id,data,step:Math.max(0,Math.min(4,Number(input.step)||0)),removedBenefits:Array.isArray(input.removedBenefits)?input.removedBenefits.filter(v=>typeof v==='string'):[],status:sent?'접수 완료':(surveySubmitting||data.surveySubmittedAt)?'설문 접수':'임시저장',createdAt:previous.createdAt||now,updatedAt:now,submittedAt:sent?now:previous.submittedAt||null};
 await writeConsultRecord(env,key,record,{name,status:record.status,updatedAt:now});
 return json({id,status:record.status,updatedAt:now});
 }catch{return json({error:'저장하지 못했습니다. 입력 내용은 화면에 남아 있으니 다시 시도해 주세요.'},500);}
}
const core = {async fetch(req,env){
 try{
  const session=await customerSession(req,env);if(session.response)return session.response;
  const result=await applicationFetch(req,env);
  const response=new Response(result.body,result);
  response.headers.set('X-Content-Type-Options','nosniff');
  response.headers.set('Referrer-Policy','same-origin');
  if(session.cookie)response.headers.append('Set-Cookie',session.cookie);
  return response;
 }catch{return json({error:'연결을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'},503);}
}};

export default core;
