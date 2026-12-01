const certCache=new Map();
function decode(value){return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
function json(value){return JSON.parse(new TextDecoder().decode(decode(value)));}
export async function verifiedOwner(request,env,fetcher=fetch){
 const issuer=env.ACCESS_ISSUER,audience=env.ACCESS_AUDIENCE;
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||'')||!audience||!env.ADMIN_EMAIL||!env.OPERATOR_OWNER_SUBJECT)return null;
 let admins;try{admins=JSON.parse(env.ADMIN_ACCOUNT_IDS);}catch{return null;}
 if(!Array.isArray(admins)||admins.length!==1||admins[0]!==env.OPERATOR_OWNER_SUBJECT)return null;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16000)return null;
 try{
  const parts=token.split('.');if(parts.length!==3)return null;
  const [head,payload,signature]=parts,h=json(head),p=json(payload),now=Math.floor(Date.now()/1000);
  if(h.alg!=='RS256'||typeof h.kid!=='string'||h.kid.length>200)return null;
  if(p.iss!==issuer||!(Array.isArray(p.aud)?p.aud:[p.aud]).includes(audience)||!Number.isFinite(p.exp)||p.exp<=now||!Number.isFinite(p.iat)||p.iat>now+30||(p.nbf!==undefined&&(!Number.isFinite(p.nbf)||p.nbf>now))||typeof p.sub!=='string'||!p.sub||typeof p.email!=='string'||p.email.toLowerCase()!==env.ADMIN_EMAIL.toLowerCase())return null;
  let cached=certCache.get(issuer);
  if(!cached||cached.expires<=Date.now()){
   const response=await fetcher(issuer+'/cdn-cgi/access/certs',{redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!response.ok)return null;
   const data=await response.json();if(!Array.isArray(data.keys))return null;
   cached={keys:data.keys,expires:Date.now()+60000};certCache.set(issuer,cached);
  }
  const jwk=cached.keys.find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.use||k.use==='sig'));
  if(!jwk)return null;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(signature),new TextEncoder().encode(head+'.'+payload)))return null;
  return env.OPERATOR_OWNER_SUBJECT;
 }catch{return null;}
}
