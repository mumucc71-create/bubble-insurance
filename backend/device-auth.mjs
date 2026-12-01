export const validPairCode=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const validDeviceToken=value=>typeof value==='string'&&/^d_[a-f0-9]{64}$/.test(value);
export async function deviceOwner(sql,token,digest){
 if(!validDeviceToken(token))return null;
 const rows=await sql`SELECT d.owner_id FROM insurance_app.admin_devices d JOIN insurance_app.admin_principals p ON p.owner_id=d.owner_id WHERE d.token_hash=${await digest(token)} AND d.active=true AND p.active=true`;
 return rows[0]?.owner_id||null;
}
export async function pairDevice(sql,body,digest){
 if(!validPairCode(body.code)||!validDeviceToken(body.token))return {status:400,error:'기기 연결 주소를 확인해 주세요.'};
 const pairHash=await digest(body.code),tokenHash=await digest(body.token);
 return sql.begin(async tx=>{
  const rows=await tx`SELECT d.id,d.token_hash,d.label,d.owner_id FROM insurance_app.admin_devices d JOIN insurance_app.admin_principals p ON p.owner_id=d.owner_id WHERE d.pairing_hash=${pairHash} AND d.active=true AND p.active=true FOR UPDATE OF d`;
  const row=rows[0];if(!row)return {status:403,error:'사용할 수 없는 기기 연결 주소입니다.'};
  if(row.token_hash&&row.token_hash!==tokenHash)return {status:409,error:'이미 다른 기기에 연결된 주소입니다.'};
  if(!row.token_hash)await tx`UPDATE insurance_app.admin_devices SET token_hash=${tokenHash},paired_at=${Date.now()} WHERE id=${row.id}`;
  return {status:200,connected:true,label:row.label};
 });
}
