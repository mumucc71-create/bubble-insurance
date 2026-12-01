import postgres from 'npm:postgres@3.4.5';
import core from './core.mjs';
import {adapters} from './adapters.mjs';
import {deviceOwner,pairDevice} from './device-auth.mjs';
const ORIGIN='https://mumucc71-create.github.io';
const API=Deno.env.get('SUPABASE_URL')!;
const sql=postgres(Deno.env.get('SUPABASE_DB_URL')!,{prepare:false,max:2,idle_timeout:20,connection:{search_path:'insurance_app,pg_catalog'}});
const digest=async(s:string)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const error=(s:number,message:string)=>Response.json({error:message},{status:s});
function key(){const modern=Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');return modern?JSON.parse(modern).default:Deno.env.get('SUPABASE_ANON_KEY');}
async function owner(req:Request){
 const authorization=req.headers.get('Authorization')||'';
 if(authorization.startsWith('Bearer d_'))return deviceOwner(sql,authorization.slice(7),digest);
 if(!/^Bearer [A-Za-z0-9_.-]+$/.test(authorization))return null;
 const r=await fetch(API+'/auth/v1/user',{headers:{apikey:key(),Authorization:authorization}});if(!r.ok)return null;
 const user=await r.json();
 const allowed=await sql`SELECT user_id FROM insurance_app.owners WHERE user_id=${user.id}::uuid AND active=true`;if(!allowed.length)return null;
 try{const jwt=JSON.parse(atob(authorization.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));const session=await sql`SELECT id FROM auth.sessions WHERE id=${jwt.session_id}::uuid AND user_id=${user.id}::uuid`;if(!session.length)return null;}catch{return null;}
 return user.id;
}
async function handle(req:Request){
 const url=new URL(req.url);let path=url.pathname.replace(/^(?:\/functions\/v1)?\/insurance-api/,'');if(!path.startsWith('/api/'))return error(404,'페이지를 찾을 수 없습니다.');
 const origin=req.headers.get('Origin');const bot=path.startsWith('/api/bot/')||path.startsWith('/api/phone/');
 if(!bot&&origin!==ORIGIN)return error(403,'앱에서 다시 시도해 주세요.');
 if(req.method==='OPTIONS')return new Response(null,{status:204});
 if(Number(req.headers.get('content-length')||0)>100000)return error(413,'요청이 너무 큽니다.');
 if(path==='/api/health'&&req.method==='GET')return Response.json({online:true});
 if(path==='/api/admin/device-pair'&&req.method==='POST'){
  if(!req.headers.get('content-type')?.startsWith('application/json'))return error(415,'JSON 요청이 필요합니다.');
  const text=await req.text();if(text.length>2048)return error(413,'요청이 너무 큽니다.');
  let body;try{body=JSON.parse(text);}catch{return error(400,'요청을 확인해 주세요.');}
  if(!body||typeof body!=='object')return error(400,'요청을 확인해 주세요.');
  const result=await pairDevice(sql,body,digest);return Response.json(result,{status:result.status});
 }
 const configs=await sql`SELECT value FROM insurance_app.settings WHERE key='runtime'`;const cfg=configs[0]?.value;if(!cfg)return error(503,'서버 연결을 준비하고 있습니다.');
 const admins=await sql`SELECT user_id::text AS user_id FROM insurance_app.owners WHERE active=true UNION SELECT owner_id AS user_id FROM insurance_app.admin_principals WHERE active=true`;
 if(path==='/api/session'&&req.method==='POST'){
  const ipHash=await digest(cfg.OPERATOR_LOGIN_SECRET+'|'+(req.headers.get('x-forwarded-for')||'unknown'));
  const rate=await sql`INSERT INTO insurance_app.limits(key,slot,count) VALUES(${ipHash},${Math.floor(Date.now()/60000)},1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN limits.slot=excluded.slot THEN limits.count+1 ELSE 1 END,slot=excluded.slot RETURNING count`;
  if(rate[0].count>10)return error(429,'잠시 후 다시 열어 주세요.');
  const token='g_'+[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
  await sql`DELETE FROM insurance_app.guests WHERE expires_at<${Date.now()}`;
  await sql`INSERT INTO insurance_app.guests(token_hash,subject,expires_at) VALUES(${await digest(token)},${'guest:'+crypto.randomUUID()},${Date.now()+86400000})`;
  return Response.json({token,expiresAt:Date.now()+86400000});
 }
 let subject:string|null=null;
 if(path.startsWith('/api/admin/')){subject=await owner(req);if(!subject)return error(403,'등록된 기기에서 관리자 앱을 열어 주세요.');}
 else if(!bot){const token=req.headers.get('X-Customer-Session')||'';if(!/^g_[0-9a-f]{64}$/.test(token))return error(401,'앱을 다시 열어 주세요.');const r=await sql`SELECT subject FROM insurance_app.guests WHERE token_hash=${await digest(token)} AND expires_at>${Date.now()}`;subject=r[0]?.subject;if(!subject)return error(401,'이용 시간이 만료되었습니다. 앱을 다시 열어 주세요.');}
 const headers=new Headers(req.headers);for(const h of [...headers.keys()])if(h.startsWith('oai-'))headers.delete(h);
 if(subject)headers.set('oai-authenticated-user-id',subject);
 headers.set('Origin',ORIGIN);
 const env={...cfg,...adapters(sql),ADMIN_ACCOUNT_IDS:JSON.stringify(admins.map(r=>r.user_id)),CUSTOMER_ORIGIN:API+'/functions/v1/insurance-api'};
 const body=['GET','HEAD'].includes(req.method)?undefined:await req.text();if(body&&body.length>100000)return error(413,'요청이 너무 큽니다.');
 return core.fetch(new Request(ORIGIN+path+url.search,{method:req.method,headers,body}),env);
}
Deno.serve(async req=>{
 let res;try{res=await handle(req);}catch{res=error(503,'서버 연결을 확인하고 있습니다. 잠시 후 다시 시도해 주세요.');}
 const headers=new Headers(res.headers);headers.delete('Set-Cookie');headers.set('Cache-Control','no-store');headers.set('X-Content-Type-Options','nosniff');
 if(req.headers.get('Origin')===ORIGIN){headers.set('Access-Control-Allow-Origin',ORIGIN);headers.set('Vary','Origin');headers.set('Access-Control-Allow-Headers','Content-Type,Authorization,X-Customer-Session,X-CSRF-Token,apikey');headers.set('Access-Control-Allow-Methods','GET,POST,OPTIONS');}
 return new Response(res.body,{status:res.status,headers});
});
