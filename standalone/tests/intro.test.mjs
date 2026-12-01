import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const elements={};for(const key of ['#welcome','#consultMain','#designScreen'])elements[key]={hidden:false,before(){}};
let handler,started=0,shown=0;const memory=new Map();
const intro={setAttribute(){},addEventListener(name,fn){handler=fn},querySelector(){return {focus(){}}}};
const ctx={document:{createElement(){return intro}},$:key=>elements[key],esc:x=>String(x),sessionStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},startConsultation(){started++},show(){shown++},form:{elements:{name:{focus(){}}}},window:{scrollTo(){}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('public/intro.js','utf8'),ctx);
assert(!intro.innerHTML.includes('이고은'));assert(!intro.innerHTML.includes('010-8987-2402'));assert(intro.innerHTML.includes('data-intro="protest"'));assert(!intro.innerHTML.includes('전화 안내를 받았어요'));assert.equal(started,0);assert.equal(elements['#consultMain'].hidden,true);
const click=action=>handler({target:{closest:()=>({dataset:{intro:action}})}});
for(const route of [['permission','benefit','protest','purpose','decision'],['broadcast','broadcastReason','protest','purpose','decision']]){
 vm.runInContext("introKey='greeting';introHistory=[];showIntro()",ctx);
 for(const key of route)click(key);
 assert(intro.innerHTML.includes('AI 상담사와 계속 상담하기'));assert(intro.innerHTML.includes('CJ 전문 상담사와 상담하기'));assert(!intro.innerHTML.includes('포기'));assert(!intro.innerHTML.includes('종료'));
}
click('proposal');assert(intro.innerHTML.includes('맞춤 설계'));assert(intro.innerHTML.includes('AI 상담사와 계속 상담하기'));assert.equal(started,0);
click('decision');click('meeting');assert(intro.innerHTML.includes('tel:010-8987-2402'));assert(!intro.innerHTML.includes('접수되었습니다'));assert.equal(started,0);
click('decision');assert(intro.innerHTML.includes('data-intro="checklist"'));click('checklist');assert.equal((intro.innerHTML.match(/<li>/g)||[]).length,4);assert(intro.innerHTML.includes('100세 만기'));assert(intro.innerHTML.includes('data-intro="join">내 보험 확인하기'));assert.equal(started,0);click('back');assert(intro.innerHTML.includes('AI 상담사와 계속 상담하기'));click('cancerBasic');assert(intro.innerHTML.includes('기존 암진단비'));click('cancerRepeat');click('cancerTreatment');click('vascularScope');click('circulatoryTreatment');assert.equal(started,0);assert(!intro.innerHTML.includes('umbrella-check.png'));click('join');assert.equal(started,1);assert.equal(intro.hidden,true);assert.equal(vm.runInContext('step',ctx),0);
console.log('PASS: both script paths, proposal response, exit without registration, meeting phone link, optional identity entry.');

assert(!fs.readFileSync('public/intro.js','utf8').includes('앞으로 다른 보험을 보실 때도'));
