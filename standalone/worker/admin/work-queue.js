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
