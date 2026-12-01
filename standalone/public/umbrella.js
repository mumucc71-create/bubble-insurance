// Manual coverage markings only: no inference from imported insurance records.
const umbrellaRows=[
 [['cancer-repeat','암진단','계속받는 암'],['cancer-term','암진단','100세 만기','비갱신'],['noncovered-surgery','비통치','수술'],['noncovered-radiation','비통치','방사선'],['noncovered-drug','비통치','약물']],
 [['cancer-surgery','암통치','수술'],['cancer-radiation','암통치','방사선'],['cancer-drug','암통치','약물']],
 [['brain-wide','뇌','넓은 보장','뇌혈관질환'],['brain-surgery','뇌','수술'],['brain-icu','뇌','중환자'],['brain-lysis','뇌','혈전용해'],['brain-removal','뇌','혈전제거']],
 [['circulation','순통치']],
 [['heart-wide','심장','넓은 보장','부정맥 포함'],['heart-surgery','심장','수술'],['heart-icu','심장','중환자'],['heart-lysis','심장','혈전용해'],['heart-removal','심장','혈전제거']],
 [['surgery-grade','수술비','1~5종'],['surgery-injury','수술비','상해'],['surgery-disease','수술비','질병']],
 [['care-use','간병','사용20'],['care-support','간병','지원'],['care-hospital','간병','요양병원180'],['care-injury','간병','상해'],['care-disease','간병','질병'],['medical','실손']]
];
function puzzleEdge(x1,y1,x2,y2,bump=10){
 const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy),nx=-dy/len*bump,ny=dx/len*bump;
 const p=(t,n=0)=>`${x1+dx*t+nx*n},${y1+dy*t+ny*n}`;
 return `L${p(.37)} C${p(.47)} ${p(.35,1)} ${p(.5,1)} C${p(.65,1)} ${p(.53)} ${p(.63)} L${p(1)}`;
}
function umbrellaHorizontal(x1,x2,y){
 const points=[];const count=Math.ceil(Math.abs(x2-x1)/3);
 for(let i=0;i<=count;i++){const x=x1+(x2-x1)*i/count;const phase=((x%100)+100)%100;const bump=phase>35&&phase<65?12*Math.sin(Math.PI*(phase-35)/30):0;points.push(`${i?'L':'L'}${x},${y+bump}`);}return points.join(' ');
}
function umbrellaHtml(){
 const marks=designData.umbrellaMarks||{};let shapes='';
 umbrellaRows.forEach((row,r)=>row.forEach((item,c)=>{
 const w=600/row.length,x=c*w,y=260+r*110,h=110;
 // Shared row edges use a common continuous curve; each vertical joint is reversible.
 const top=r===0?`M${x},${70+190*((x-300)/300)**2} Q${x+w/2},${70+190*((x+w/2-300)/300)**2-190*(w/600)**2} ${x+w},${70+190*((x+w-300)/300)**2} L${x+w},${y}`:`M${x},${y}`+umbrellaHorizontal(x,x+w,y);
 let d=top+(c===row.length-1?`L${x+w},${y+h}`:puzzleEdge(x+w,y,x+w,y+h));
 d+=umbrellaHorizontal(x+w,x,y+h)+(c===0?`L${x},${y}`:puzzleEdge(x,y+h,x,y,-10))+'Z';
 const cy=r===0?250:y+55, lines=item.slice(1), title=lines.length>1?lines.shift():'';
 const selected=marks[item[0]]===true;
 shapes+=`<g class="umbrella-piece ${selected?'marked':''}" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${esc(item.slice(1).join(' '))}" data-umbrella="${item[0]}"><path d="${d}"/>${title?`<text class="puzzle-category" x="${x+w/2}" y="${cy-26}">${title}</text>`:''}${lines.map((line,i)=>`<text x="${x+w/2}" y="${cy+(i-(lines.length-1)/2)*25+7}" ${line.length>7?'class="puzzle-small"':''}>${esc(line)}</text>`).join('')}</g>`;
 }));
 return `<section class="umbrella-check"><h2>내 보험 점검</h2><svg viewBox="-15 35 630 1210" aria-label="직접 색칠하는 보험 점검 우산">${shapes}<path class="umbrella-handle" d="M300 1030V1150 Q300 1220 245 1200 Q220 1190 220 1160"/></svg><div id="umbrellaSave" role="status"></div></section>`;
}
selfCheckHtml=umbrellaHtml;
selfCheckResultHtml=()=>{const marks=designData.umbrellaMarks||{};const selected=umbrellaRows.flat().filter(a=>marks[a[0]]===true);return `<h3>직접 표시한 보장</h3>${selected.length?`<p>${selected.map(a=>esc(a.slice(1).join(' · '))).join(' / ')}</p>`:'<p>표시한 항목 없음</p>'}`;};
async function toggleUmbrella(piece){
 if(!piece||(designStage!==0&&coverageState?.state!=='completed'))return;
 const id=piece.dataset.umbrella;if(!umbrellaRows.flat().some(a=>a[0]===id))return;
 designData.umbrellaMarks||={};designData.umbrellaMarks[id]=!designData.umbrellaMarks[id];
 piece.classList.toggle('marked',designData.umbrellaMarks[id]);piece.setAttribute('aria-pressed',String(designData.umbrellaMarks[id]));syncDesign();changeVersion++;
 const notice=$('#umbrellaSave');if(notice)notice.textContent='저장 중…';const ok=await persist(false);if(notice?.isConnected)notice.textContent=ok?'저장됨':'저장하지 못했습니다. 임시저장으로 다시 시도해 주세요.';
}
$('#designContent').addEventListener('click',e=>toggleUmbrella(e.target.closest('[data-umbrella]')));
$('#designContent').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-umbrella]')){e.preventDefault();toggleUmbrella(e.target);}});
// The introduction opens before identity entry (intro.js).

// Only shown after the customer has viewed the completed coverage result.
selfCheckHtml=function(){
 const entries=designData.umbrellaEntries||{};
 return `<section class="umbrella-check"><h2>내 보험 점검 · 빈칸 채우기</h2><svg viewBox="0 220 1024 1160" role="img" aria-label="보험 점검 우산"><image href="/umbrella-check.png" width="1024" height="1536"/></svg><p>확인한 내 보험 내용을 항목별로 적어 주세요.</p><div class="grid">${umbrellaRows.flat().map(item=>`<label class="field">${esc(item.slice(1).join(' · '))}<input type="text" maxlength="120" data-umbrella-entry="${item[0]}" value="${esc(entries[item[0]]||'')}" placeholder="가입금액 또는 보장 내용"></label>`).join('')}</div></section>`;
};
$('#designContent').addEventListener('input',e=>{
 const id=e.target.dataset.umbrellaEntry;
 if(!id||coverageState?.state!=='completed'||!coverageUmbrellaOpen||!umbrellaRows.flat().some(item=>item[0]===id))return;
 designData.umbrellaEntries||={};designData.umbrellaEntries[id]=e.target.value;syncDesign();scheduleSave();
});
