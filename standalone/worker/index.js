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
export default {async fetch(req,env){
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
