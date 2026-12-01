import core from '../dist/server/index.js';
import { verifiedOwner } from './identity.mjs';
const reject=(message,status)=>new Response(JSON.stringify({error:message}),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
export function gateway(app=core,verify=verifiedOwner){return {async fetch(request,env){
 try {
  const url=new URL(request.url),path=url.pathname;
  const role=env.APP_ROLE;
  const expected=role==='customer'?env.CUSTOMER_ORIGIN:role==='admin'?env.ADMIN_ORIGIN:null;
  if(!expected||url.origin!==expected||!env.CUSTOMER_ORIGIN?.startsWith('https://')||!env.ADMIN_ORIGIN?.startsWith('https://')||env.CUSTOMER_ORIGIN===env.ADMIN_ORIGIN)return reject('앱 주소 연결을 준비하고 있습니다.',503);
  // Never trust caller-supplied Sites identity headers on the public Internet.
  const headers=new Headers(request.headers);
  for(const name of [...headers.keys()])if(name.startsWith('oai-'))headers.delete(name);
  if(role==='customer'){
   if(path==='/manage'||path==='/admin'||path.startsWith('/admin/')||path.startsWith('/api/admin/')||path==='/signin-with-chatgpt')return reject('페이지를 찾을 수 없습니다.',404);
  }else{
   const owner=await verify(request,env);
   if(!owner)return reject('관리자 본인 로그인이 필요합니다.',401);
   headers.set('oai-authenticated-user-id',owner);
   if(path==='/'||path==='/manage')return new Response(null,{status:302,headers:{Location:'/admin/work-login','Cache-Control':'no-store'}});
   if(!path.startsWith('/admin/')&&!path.startsWith('/api/admin/'))return reject('관리자 전용 주소입니다.',404);
  }
  const sanitized=new Request(request,{headers});
  if(['/protest-redacted.png','/umbrella-check.png'].includes(path)){
   if(!['GET','HEAD'].includes(request.method))return reject('허용되지 않는 요청입니다.',405);
   return env.STATIC.fetch(sanitized);
  }
  if(['/admin/bubble-admin.apk','/admin/home-laptop-start-bot.zip'].includes(path))return reject('독립 서버용 설치 파일 연결을 준비하고 있습니다.',410);
  const result=await app.fetch(sanitized,env);
  const response=new Response(result.body,result);
  response.headers.set('X-Content-Type-Options','nosniff');
  response.headers.set('Referrer-Policy','no-referrer');
  response.headers.set('Content-Security-Policy',response.headers.get('Content-Security-Policy')?.replace("frame-ancestors 'self' https://chatgpt.com","frame-ancestors 'none'")||"frame-ancestors 'none'; object-src 'none'");
  return response;
 }catch{return reject('연결을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.',503);}
}};}
export default gateway();
