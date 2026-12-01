import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';import fs from 'node:fs';import {webcrypto} from 'node:crypto';
import {pairDevice,deviceOwner,validDeviceToken} from '../backend/device-auth.mjs';
const hash=async s=>Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
test('pairing rejects malformed input and unknown link',async()=>{
 const sql=async()=>[];sql.begin=f=>f(sql);
 assert.equal((await pairDevice(sql,{code:'invalid',token:'d_'+'1'.repeat(64)},hash)).status,400);
 assert.equal((await pairDevice(sql,{code:'1'.repeat(64),token:'d_'+'1'.repeat(64)},hash)).status,403);
 assert.equal(await deviceOwner(sql,'anything',hash),null);
});
test('one link binds one token; network retry allowed, second device denied; no expiry',async()=>{
 const code='a'.repeat(64),token='d_'+'b'.repeat(64);let row={id:'test',owner_id:'test-owner',label:'phone',token_hash:null};
 const sql=async(parts,...values)=>{const q=parts.join('?');if(q.startsWith('SELECT d.id'))return [row];if(q.startsWith('UPDATE')){row.token_hash=values[0];return [];}if(q.startsWith('SELECT d.owner_id'))return values[0]===row.token_hash?[{owner_id:row.owner_id}]:[];throw Error(q);};sql.begin=f=>f(sql);
 assert.equal((await pairDevice(sql,{code,token},hash)).status,200);
 assert.equal((await pairDevice(sql,{code,token},hash)).status,200);
 assert.equal((await pairDevice(sql,{code,token:'d_'+'c'.repeat(64)},hash)).status,409);
 assert.equal(await deviceOwner(sql,token,hash),'test-owner');assert(validDeviceToken(token));
});
test('returning device starts without login, time limit or re-enrollment',async()=>{
 const token='d_'+'b'.repeat(64),scripts=[],requests=[];let timer=false;
 const section={hidden:false},main={hidden:true},message={textContent:''};
 const context={URLSearchParams,Headers,localStorage:{getItem:k=>k==='insurance-admin-device-v1'?token:null,setItem(){throw Error('unexpected storage');}},location:{hash:'',pathname:'/admin/',search:''},history:{replaceState(){}},crypto:webcrypto,setTimeout(){timer=true;},document:{getElementById:id=>id==='deviceConnection'?section:message,querySelector:()=>main,createElement:()=>({}),body:{append:s=>scripts.push(s)}},fetch:async(url,options)=>{requests.push({url,options});return Response.json({isAdmin:true});}};context.window=context;
 await vm.runInNewContext(fs.readFileSync('admin/auth-bridge.js','utf8'),context);
 assert.equal(main.hidden,false);assert.equal(section.hidden,true);assert.equal(scripts.length,1);assert.equal(timer,false);assert.equal(requests.length,1);assert(requests[0].url.endsWith('/api/admin/session'));assert.equal(requests[0].options.headers.get('Authorization'),'Bearer '+token);
});
test('device without a connection never opens protected UI',async()=>{
 const main={hidden:true},message={};const context={URLSearchParams,localStorage:{getItem:()=>null},location:{hash:''},document:{getElementById:()=>message,querySelector:()=>main},fetch:()=>{throw Error('should not fetch');}};context.window=context;
 await vm.runInNewContext(fs.readFileSync('admin/auth-bridge.js','utf8'),context);assert.equal(main.hidden,true);assert(message.textContent.includes('처음 한 번'));
});
