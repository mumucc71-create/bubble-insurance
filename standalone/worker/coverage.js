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
