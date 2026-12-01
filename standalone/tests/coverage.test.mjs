import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
const worker=(await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('dist/server/index.js')).toString('base64'))).default;
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync('drizzle/0000_operator_login.sql','utf8'));sqlite.exec(fs.readFileSync('drizzle/0001_device_download.sql','utf8'));
sqlite.exec(fs.readFileSync('drizzle/0002_operator_phones.sql','utf8'));
class Statement{
 constructor(sql,args=[]){this.sql=sql;this.args=args;}
 bind(...args){return new Statement(this.sql,args);}
 execute(){const q=sqlite.prepare(this.sql);if(/^\s*SELECT/i.test(this.sql)||/\bRETURNING\b/i.test(this.sql)){const results=q.all(...this.args);return {results,meta:{changes:/^\s*SELECT/i.test(this.sql)?0:results.length}};}const r=q.run(...this.args);return {results:[],meta:{changes:Number(r.changes)}};}
 async run(){return this.execute();}async all(){return this.execute();}async first(){return this.execute().results[0]||null;}
}
const DB={prepare:sql=>new Statement(sql),async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const r=statements.map(s=>s.execute());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const secret=randomBytes(48).toString('base64url'),botToken=randomBytes(32).toString('base64url'),otherToken=randomBytes(32).toString('base64url');
const owner='verified-test-owner',other='verified-test-other';
const devices=[{deviceId:'home-laptop',ownerSubject:owner,active:true,insurerIds:['lotte'],tokenSha256:createHash('sha256').update(botToken).digest('hex')},{deviceId:'other-laptop',ownerSubject:other,active:true,insurerIds:['lotte'],tokenSha256:createHash('sha256').update(otherToken).digest('hex')}];
const env={DB,ADMIN_ACCOUNT_IDS:JSON.stringify([owner,other]),OPERATOR_LOGIN_SECRET:secret,OPERATOR_LOGIN_DEVICES:JSON.stringify(devices),OPERATOR_LOGIN_PROVIDERS:JSON.stringify({mock:{name:'테스트 보험사',inspected:true,codeLengths:[6],codeAlphabet:'digits',validitySeconds:180}})};
const base='https://test.invalid';
async function call(path,{method='GET',subject,token,body,headers={}}={}){const h=new Headers(headers);if(subject)h.set('oai-authenticated-user-id',subject);if(token)h.set('Authorization','Bearer '+token);if(body!==undefined)h.set('Content-Type','application/json');const r=await worker.fetch(new Request(base+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined}),env);let data;try{data=await r.json();}catch{}return {status:r.status,data};}

const customer='/api/coverage/requests',bot='/api/bot/v1/coverage';
const identity={name:'SYNTHETIC TEST',rrnFront:'000000',rrnBack:'0000000'};
const digest=s=>createHash('sha256').update(s).digest('hex');
const record=digest(owner+'|'+identity.name+'|'+identity.rrnFront+identity.rrnBack);
const objects=new Map([['consult/'+digest(owner)+'/'+record,{data:{...identity,phone:'000-0000-0000'}}]]);
env.BUCKET={async get(key){const value=objects.get(key);return value?{json:async()=>value}:null;}};
const post=(path,body,extra={})=>call(path,{method:'POST',body,subject:owner,headers:{Origin:base},...extra});
const createBody={requestId:randomUUID(),consent:true,identifierConsent:true,consentVersion:'lotte-coverage-v1',identity};
assert.equal((await post(customer,createBody,{subject:undefined})).status,401);
assert.equal((await post(customer,createBody,{headers:{Origin:'https://wrong.invalid'}})).status,403);
assert.equal((await post(customer,{...createBody,consent:false})).status,400);
let start=await post(customer,createBody);assert.equal(start.status,201);const id=start.data.requestId;
assert.equal(start.data.state,'queued');assert(!JSON.stringify(start.data).includes(identity.name));
const duplicate=await Promise.all(Array.from({length:8},()=>post(customer,{...createBody,requestId:randomUUID()})));
assert(duplicate.every(r=>r.data.requestId===id));
assert.equal(sqlite.prepare('SELECT count(*) n FROM coverage_requests').get().n,1);
assert(!sqlite.prepare('SELECT payload_cipher FROM coverage_requests').get().payload_cipher.includes(identity.name));
assert.equal((await call(customer+'/'+id,{subject:other})).status,404);
assert.equal((await post(bot+'/claim',{claimId:randomUUID()},{token:otherToken})).data.request,null);
const claimId=randomUUID();const claimed=await post(bot+'/claim',{claimId},{token:botToken});assert.equal(claimed.data.request.customer.name,identity.name);assert.equal(claimed.data.request.state,'processing');
assert.equal((await post(bot+'/claim',{claimId},{token:botToken})).data.request.requestId,id);
assert.equal((await post(bot+'/claim',{claimId:randomUUID()},{token:botToken})).data.request,null);
const challengeId=randomUUID();const path=bot+'/requests/'+id;
const stage=(value,claim=claimId)=>post(path+'/start-status',{claimId:claim,stage:value},{token:botToken});
assert.equal((await stage('site_opened')).status,409);
assert.equal((await stage('opening','wrong')).status,404);
assert.equal((await stage('opening')).status,200);
assert.equal((await stage('opening')).status,200);
assert.equal((await stage('site_opened')).status,200);
assert.equal((await stage('site_opened')).status,200);
assert.equal((await stage('opening')).status,409);
assert.equal((await call(customer+'/'+id,{subject:owner})).data.startStage,'site_opened');
assert.equal((await post(path+'/challenge',{claimId:'wrong',challengeId,expiresAt:new Date(Date.now()+120000).toISOString()},{token:botToken})).status,404);
assert.equal((await post(path+'/challenge',{claimId,challengeId,expiresAt:new Date(Date.now()+120000).toISOString()},{token:botToken})).status,200);
assert.equal((await post(customer+'/'+id+'/code',{challengeId,code:'123'})).status,400);
assert.equal((await post(customer+'/'+id+'/code',{challengeId:randomUUID(),code:'123456'})).status,409);
assert.equal((await post(customer+'/'+id+'/code',{challengeId,code:'123456'})).status,200);
assert.equal((await post(customer+'/'+id+'/code',{challengeId,code:'123456'})).status,409);
assert(!JSON.stringify((await call(customer+'/'+id,{subject:owner})).data).includes('123456'));
assert(!sqlite.prepare('SELECT code_cipher FROM coverage_requests').get().code_cipher.includes('123456'));
const codes=await Promise.all(Array.from({length:8},()=>post(path+'/code-claim',{claimId,challengeId},{token:botToken})));
assert.equal(codes.filter(r=>r.data.code==='123456').length,1);
assert.equal(sqlite.prepare('SELECT code_cipher FROM coverage_requests').get().code_cipher,null);
assert.equal((await post(path+'/result',{claimId,result:{policies:'wrong'}},{token:botToken})).status,400);
const result={summary:'Synthetic test',policies:[{insurer:'test',product:'test',premium:'100',coverages:[{name:'test treatment',amount:'100',note:'test'}]}]};
assert.equal((await post(path+'/result',{claimId,result},{token:botToken})).status,200);
const complete=await call(customer+'/'+id,{subject:owner});assert.equal(complete.data.state,'completed');assert.deepEqual(complete.data.result,result);
assert.equal(sqlite.prepare('SELECT payload_cipher FROM coverage_requests').get().payload_cipher,null);
assert.equal((await post(path+'/challenge',{claimId,challengeId:randomUUID(),expiresAt:new Date(Date.now()+120000).toISOString()},{token:botToken})).status,409);
const newer=await post(customer,{...createBody,requestId:randomUUID()});assert.notEqual(newer.data.requestId,id);
sqlite.prepare('UPDATE coverage_requests SET expires_at=0 WHERE id=?').run(newer.data.requestId);
assert.equal((await call(customer+'/'+newer.data.requestId,{subject:owner})).data.state,'expired');
assert.equal(sqlite.prepare('SELECT payload_cipher FROM coverage_requests WHERE id=?').get(newer.data.requestId).payload_cipher,null);
console.log('PASS coverage: consent, identity isolation, CSRF, encrypted customer/code/result, duplicate requests, exclusive bot claim, exact challenge, 6 digits, one-time delivery, completed result, expiry.');
