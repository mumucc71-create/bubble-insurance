import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import {gateway} from '../external/entry.mjs';
import {verifiedOwner} from '../external/identity.mjs';
const base={APP_ROLE:'customer',CUSTOMER_ORIGIN:'https://customer.test',ADMIN_ORIGIN:'https://admin.test',ADMIN_ACCOUNT_IDS:'["owner"]',OPERATOR_OWNER_SUBJECT:'owner',OPERATOR_LOGIN_SECRET:randomBytes(48).toString('base64url')};
const req=(path,headers={},origin=base.CUSTOMER_ORIGIN)=>new Request(origin+path,{headers});
test('customer cannot access administrator even with forged identity',async()=>{
 let calls=0;const app=gateway({fetch:async()=>{calls++;return new Response('OK');}});
 for(const path of ['/admin/work-login','/admin/admin.js','/admin/bubble-admin.apk','/api/admin/session','/api/admin/v1/operator-login/challenges','/manage','/signin-with-chatgpt'])assert.equal((await app.fetch(req(path,{'oai-authenticated-user-id':'owner'}),base)).status,404);
 assert.equal(calls,0);
});
test('public requests drop all spoofed Sites headers; preserve bot bearer auth',async()=>{
 const app=gateway({fetch:async r=>{assert.equal(r.headers.get('oai-authenticated-user-id'),null);assert.equal(r.headers.get('OAI-Sites-Authorization'),null);assert.equal(r.headers.get('Authorization'),'Bearer test');return new Response('OK');}});
 assert.equal((await app.fetch(req('/api/bot/v1/operator-login/connection',{'oai-authenticated-user-id':'owner','OAI-Sites-Authorization':'wrong','Authorization':'Bearer test'}),base)).status,200);
});
test('admin requires verified owner and blocks customer/bot routes',async()=>{
 const env={...base,APP_ROLE:'admin'};let calls=0;
 const locked=gateway({fetch:()=>{calls++;}},async()=>null);
 assert.equal((await locked.fetch(req('/admin/work-login',{'oai-authenticated-user-id':'owner'},base.ADMIN_ORIGIN),env)).status,401);assert.equal(calls,0);
 const app=gateway({fetch:async r=>{assert.equal(r.headers.get('oai-authenticated-user-id'),'owner');return new Response('admin');}},async()=> 'owner');
 const root=await app.fetch(req('/',{},base.ADMIN_ORIGIN),env);assert.equal(root.status,302);assert.equal(root.headers.get('location'),'/admin/work-login');
 for(const path of ['/customer','/api/register','/api/bot/v1/operator-login/connection'])assert.equal((await app.fetch(req(path,{},base.ADMIN_ORIGIN),env)).status,404);
 assert.equal((await app.fetch(req('/admin/work-login',{},base.ADMIN_ORIGIN),env)).status,200);
 assert.equal((await app.fetch(req('/admin/home-laptop-start-bot.zip',{},base.ADMIN_ORIGIN),env)).status,410);
});
test('misconfigured or alternate origin fails closed',async()=>{
 const app=gateway();
 assert.equal((await app.fetch(req('/'),{...base,APP_ROLE:'wrong'})).status,503);
 assert.equal((await app.fetch(req('/'),{...base,ADMIN_ORIGIN:base.CUSTOMER_ORIGIN})).status,503);
 assert.equal((await app.fetch(req('/',{},'https://alias.test'),base)).status,503);
});
test('real customer core creates isolated encrypted records without GPT',async()=>{
 const objects=new Map();const env={...base,BUCKET:{get:async k=>objects.has(k)?{json:async()=>JSON.parse(objects.get(k).v)}:null,put:async(k,v,o)=>objects.set(k,{v,meta:o.customMetadata}),list:async({prefix})=>({objects:[...objects].filter(([k])=>k.startsWith(prefix)).map(([key,v])=>({key,customMetadata:v.meta})),truncated:false})}};
 const app=gateway();const a=(await app.fetch(req('/'),env)).headers.get('set-cookie').split(';')[0],b=(await app.fetch(req('/'),env)).headers.get('set-cookie').split(';')[0];
 const call=(path,cookie,data)=>app.fetch(new Request(base.CUSTOMER_ORIGIN+path,{method:'POST',headers:{Cookie:cookie,Origin:base.CUSTOMER_ORIGIN,'Content-Type':'application/json','oai-authenticated-user-id':'owner'},body:JSON.stringify(data)}),env);
 const saved=await call('/api/register',a,{data:{name:'SYNTHETIC',rrnFront:'000000',rrnBack:'0000000'}});assert.equal(saved.status,200);const {id}=await saved.json();assert(![...objects.values()][0].v.includes('SYNTHETIC'));
 assert.equal((await call('/api/load',b,{id})).status,404);
 assert.equal((await call('/api/load',a,{id})).status,200);
 assert.equal((await call('/api/list',a+'x',{})).status,401);
});
test('JWT signature, issuer, audience, expiry, future nbf and owner enforced',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test';
 const env={...base,ACCESS_ISSUER:'https://unit.cloudflareaccess.com',ACCESS_AUDIENCE:'aud',ADMIN_EMAIL:'owner@example.test'};
 const fetcher=async url=>{assert.equal(url,env.ACCESS_ISSUER+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]});};
 const now=Math.floor(Date.now()/1000),payload={iss:env.ACCESS_ISSUER,aud:['aud'],exp:now+100,iat:now,sub:'subject',email:env.ADMIN_EMAIL};
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 async function token(p=payload){const s=encode({alg:'RS256',kid:'test'})+'.'+encode(p);return s+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(s))).toString('base64url');}
 const check=async t=>verifiedOwner(req('/admin/work-login',{'Cf-Access-Jwt-Assertion':t}),env,fetcher);
 assert.equal(await check(await token()),'owner');
 for(const change of [{iss:'https://evil.test'},{aud:['wrong']},{email:'someone@example.test'},{exp:now-1},{nbf:now+50},{iat:now+100}])assert.equal(await check(await token({...payload,...change})),null);
 const valid=await token();const parts=valid.split('.');parts[1]=encode({...payload,email:'other@example.test'});assert.equal(await check(parts.join('.')),null);
 parts[1]=encode({...payload,exp:now+200});assert.equal(await check(parts.join('.')),null);
 assert.equal(await verifiedOwner(req('/'),env,fetcher),null);
});
test('deploy configs route assets through worker and separate roles',()=>{
 for(const role of ['customer','admin']){const c=JSON.parse(fs.readFileSync('wrangler.'+role+'.jsonc'));assert.equal(c.main,'external/entry.mjs');assert.equal(c.assets.run_worker_first,true);assert.equal(c.vars.APP_ROLE,role);assert.notEqual(c.vars.ADMIN_ORIGIN,c.vars.CUSTOMER_ORIGIN);}
});
