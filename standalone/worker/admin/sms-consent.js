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
