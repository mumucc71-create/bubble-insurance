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
const admin='/api/admin/v1/operator-login',bot='/api/bot/v1/operator-login';
const session=(await call('/api/admin/session',{subject:owner})).data;
const csrf={Origin:base,'X-CSRF-Token':session.csrfToken};
const postBot=(path,body)=>call(bot+path,{method:'POST',token:botToken,body});
const postAdmin=(path,body,extra={})=>call(admin+path,{method:'POST',subject:owner,headers:csrf,body,...extra});

const path='/api/admin/v1/operator-login/manual-inputs',bp='/api/bot/v1/operator-login/manual-inputs';
const save=b=>call(path,{method:'POST',subject:owner,headers:csrf,body:b});
const entry={insurerId:'lotte',baseRevision:null,revision:randomUUID(),code:'001234',confirmed:false};
assert.equal((await call(path)).status,401);
assert.equal((await save(entry)).status,200);
const phone=await call(path,{subject:owner}),laptop=await call(path,{subject:owner});
assert.equal(phone.data.entries[0].code,'001234');assert.deepEqual(phone.data,laptop.data);
assert.equal((await call(path,{subject:other})).data.entries.length,0);
assert.equal((await call(bp,{token:botToken})).data.entries.length,0);
assert.equal((await save(entry)).status,200);
const confirmed={...entry,baseRevision:entry.revision,revision:randomUUID(),confirmed:true};
assert.equal((await save(confirmed)).status,200);
assert.equal((await call(bp,{token:botToken})).data.entries[0].code,'001234');
assert.equal((await call(bp,{token:otherToken})).data.entries.length,0);
assert.equal((await save({...entry,revision:randomUUID(),code:'999999'})).status,409);
assert.equal((await call(path,{subject:owner})).data.entries[0].code,'001234');
assert.ok(!sqlite.prepare('SELECT cipher FROM operator_manual_inputs').get().cipher.includes('001234'));
assert.equal((await save({...entry,baseRevision:confirmed.revision,revision:randomUUID(),code:'',confirmed:false})).status,200);
assert.equal((await call(path,{subject:owner})).data.entries[0].code,'');
assert.equal((await call(bp,{token:botToken})).data.entries.length,0);
console.log('PASS manual input: no challenge required, phone/laptop identical, leading zeros, owner isolation, confirmed bot read, encrypted storage, retry, stale write rejection, clear.');
