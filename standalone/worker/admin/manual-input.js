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
