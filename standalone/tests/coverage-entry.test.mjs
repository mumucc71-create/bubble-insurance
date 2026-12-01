import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const events={};const elements={};for(const key of ['#consultMain','#welcome','#designScreen','#next','#coverageCancel','#designContent','#coverageAgree','#coverageIdentifierAgree','#coverageConsentError','#coverageStart'])elements[key]={hidden:false,before(){},addEventListener(type,fn){this[type]=fn},insertAdjacentHTML(){}};
const notice={hidden:true,addEventListener(t,fn){this[t]=fn}};let shown=0,requested=0,oldRegister=0;
const fields={surveyResultShown:{value:'1'},surveyPosition:{value:'10'}};
const ctx={coverageDialog:{children:[]},form:{elements:fields},get:k=>fields[k]?.value||'',changeVersion:0,scheduleSave(){},window:{addEventListener:(k,fn)=>{const prior=events[k];events[k]=()=>{prior?.();fn();};},scrollTo(){}},document:{querySelectorAll:()=>[{append(){}}],createElement:(()=>{let n=0;return ()=>n++===0?{hidden:true,insertAdjacentHTML(){}}:n===2?notice:{hidden:true,addEventListener(){}}})()},$:k=>elements[k],step:0,show(){},registerAndContinue(){oldRegister++},async registerProfile(){ctx.step=1;ctx.show();return true},initDesign(){shown++},beginCoverage(){requested++},startConsultation(){elements['#consultMain'].hidden=false},coverageState:{state:'queued'},designData:{coverageRequestId:'test'},saveDesign:async()=>true,renderDesign(){}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('public/coverage-entry.js','utf8'),ctx);
elements['#coverageStart'].onclick=async()=>{requested++};elements['#coverageAgree'].checked=true;elements['#coverageIdentifierAgree'].checked=true;
ctx.window.directCoverageEntry=true;ctx.show();assert.equal(elements['#next'].textContent,'본인 보험 확인');await ctx.registerAndContinue();assert.equal(shown,1);assert.equal(requested,1);assert.equal(elements['#designScreen'].hidden,true);assert.equal(notice.hidden,true);assert.equal(oldRegister,0);
events['coverage-request-started']();assert.equal(ctx.step,1);assert.equal(fields.surveyResultShown.value,'');assert.equal(fields.surveyPosition.value,'0');assert.equal(ctx.window.directCoverageEntry,false);assert(notice.innerHTML.includes('설문'));
ctx.coverageState={state:'awaiting_code'};events['coverage-updated']();assert(notice.innerHTML.includes('인증번호 입력하기'));
ctx.coverageState={state:'completed'};events['coverage-updated']();assert(notice.innerHTML.includes('내 보험 결과 보기'));assert.equal(ctx.step,1);console.log('PASS identity -> lookup -> existing survey; authentication and completion notices do not interrupt answers.');

fields.surveyPosition.value='4';ctx.continueCoverageForm();assert.equal(fields.surveyPosition.value,'4');assert.equal(ctx.step,1);
const source=fs.readFileSync('public/coverage.js','utf8');assert(source.includes('기다리는 동안 설문을 이어가세요'));assert(source.includes('id="continueCoverageForm">설문 이어가기'));

ctx.coverageState={state:'expired'};events['coverage-updated']();assert(notice.innerHTML.includes('다시 요청하기'));const before=requested;await notice.click();assert.equal(requested,before);assert.equal(ctx.step,0);assert.equal(ctx.window.directCoverageEntry,true);assert(!fs.readFileSync('public/coverage.js','utf8').includes('보험 확인을 완료하지 못했어요'));

for(const state of ['queued','awaiting_code','failed','expired','completed']){
 ctx.coverageState={state};ctx.renderCoverageCompletion();
 const html=vm.runInContext('coverageCompletion.innerHTML',ctx);
 assert.equal(html.includes('검색이 완료되었습니다'),state==='completed');
 assert.equal(/data-coverage-open disabled/.test(html),state!=='completed');
}
console.log('PASS: result opening is enabled only for completed coverage.');
