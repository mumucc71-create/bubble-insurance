const healthSchemas={
medicine:{title:'복용 약',hint:'약 이름을 몰라도 “고혈압약”처럼 적으면 돼요. 기간은 “10년”, “6개월”, “기억 안 남”으로 적어주세요.',fields:[['drug','어떤 약인가요?','고혈압약 / 당뇨약 / 고지혈증약'],['duration','복용한 기간','10년 / 6개월 / 기억 안 남'],['medState','현재 복용 상태',['복용 중','중단함','가끔 복용','확인 필요']],['note','추가 설명','중단했다면 언제 중단했는지 등']]},
recent:{title:'3개월 이내 방문',hint:'가벼운 타박상·염좌도 적어주세요. 정확한 날짜나 진단명을 몰라도 대략 날짜와 증상을 말로 적을 수 있어요.',fields:[['datePrecision','방문 날짜를 기억하시나요?',['정확히 알아요','대략 기억해요','기억 안 남']],['date','방문 날짜 또는 대략 시기','2026.11.10 / 11월 초 / 약 한 달 전'],['reason','아픈 곳·증상·방문 이유','왼쪽 어깨가 아파서 / 오른쪽 무릎 타박상'],['diagnosis','진단받은 병명이나 의사 설명','염좌라고 들었어요 / 진단명은 몰라요'],['treatment','검사·치료·약과 방문 횟수','엑스레이, 물리치료 2회, 약 3일 등'],['state','지금 상태·추가 진료 계획','나았어요 / 아직 통증 / 검사 결과 기다리는 중']]},
history:{title:'5년 이내 입원·수술',hint:'입원 또는 수술한 이력만 건별로 적어주세요. 진단명을 모르면 아팠던 부위와 증상을 말로 설명해 주세요.',fields:[['kind','어떤 이력인가요?',['입원만','수술만','입원과 수술','확인 필요']],['datePrecision','날짜를 기억하시나요?',['정확히 알아요','대략 기억해요','기억 안 남']],['date','입원·수술 날짜 또는 대략 시기','2024년 5월 / 약 2년 전'],['diagnosis','아픈 곳·증상 또는 진단명','왼쪽 어깨 통증 / 오른쪽 팔 골절'],['surgery','수술명 또는 어떤 수술인지','회전근개 수술 / 철심을 넣었어요 / 수술 안 함'],['days','입원 기간·일수','5일 / 5월 1일~5일 / 기억 안 남'],['state','치료 결과·현재 상태','치료 끝남 / 통원 중 / 추가 수술 예정']]}
};
const healthReportLabels={medicine:{drug:'복용 약',duration:'복용 기간',medState:'복용 상태',note:'추가 내용'},recent:{datePrecision:'방문 시기 정확도',date:'방문 시기',reason:'부위·증상 및 방문 사유',diagnosis:'진단명·의사 소견',treatment:'검사·치료·투약 및 방문 횟수',state:'현재 상태·추가 진료'},history:{kind:'이력 구분',datePrecision:'입원·수술 시기 정확도',date:'입원·수술 시기',diagnosis:'부위·증상 및 진단명',surgery:'수술명',days:'입원 기간',state:'현재 상태'}};
function healthField(key,index,[field,title,example],value=''){
 title=healthReportLabels[key]?.[field]||title;
 const id=`health-${key}-${index}-${field}`;
 if(Array.isArray(example))return `<label class="field" for="${id}">${title}<select id="${id}" data-health-field="${field}"><option value="">선택해 주세요</option>${example.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`;
 return `<label class="field" for="${id}">${title}<input id="${id}" data-health-field="${field}" type="text" maxlength="600" placeholder="${esc(example)}" value="${esc(value)}"></label>`;
}
for(const [key,schema]of Object.entries(healthSchemas)){
 const area=$('#detail-'+key),legacy=form.elements[key+'Detail'];legacy.hidden=true;legacy.parentElement.hidden=true;
 area.insertAdjacentHTML('beforeend',`<input type="hidden" name="${key}Entries" value="[]"><div id="entries-${key}"></div><button type="button" class="secondary wide" data-add-health="${key}">+ ${schema.title} 추가</button>`);
}
function mergeHealthLocation(key,entry){
 const row={...entry};if(key!=='recent'&&key!=='history')return row;
 const target=key==='recent'?'reason':'diagnosis';
 const location=[row.side,row.body].filter(Boolean).join(' ');
 if(location)row[target]=[location,row[target]].filter(Boolean).join(' · ');
 delete row.side;delete row.body;return row;
}
function getHealthRows(key){try{const rows=JSON.parse(form.elements[key+'Entries'].value)||[];return Array.isArray(rows)?rows.map(row=>mergeHealthLocation(key,row)):[];}catch{return [];}}
function renderHealth(key){const schema=healthSchemas[key];$('#entries-'+key).innerHTML=getHealthRows(key).map((row,index)=>`<article class="health-entry" data-health-key="${key}" data-health-index="${index}"><div class="entry-head"><b>${schema.title} ${index+1}</b><button type="button" class="secondary" data-remove-health="${key}" data-index="${index}" aria-label="${schema.title} ${index+1} 삭제">삭제</button></div>${schema.fields.map(f=>healthField(key,index,f,row[f[0]]||'')).join('')}${row.legacy?`<p class="hint">이전에 작성한 내용: ${esc(row.legacy)}</p>`:''}</article>`).join('');}
function syncHealth(key){const rows=[...document.querySelectorAll(`[data-health-key="${key}"]`)].map((el,i)=>{const row={...getHealthRows(key)[i]};el.querySelectorAll('[data-health-field]').forEach(input=>row[input.dataset.healthField]=input.value);const old=getHealthRows(key)[i];if(old?.legacy)row.legacy=old.legacy;return row;});form.elements[key+'Entries'].value=JSON.stringify(rows);form.elements[key+'Detail'].value=rows.map((row,index)=>{const values=healthSchemas[key].fields.filter(([f])=>row[f]).map(([f,title])=>title+': '+row[f]);if(row.legacy)values.push('이전 내용: '+row.legacy);return values.length?`${index+1}. ${values.join(' / ')}`:'';}).filter(Boolean).join('\n');}
function addHealth(key){const rows=getHealthRows(key);rows.push({});form.elements[key+'Entries'].value=JSON.stringify(rows);renderHealth(key);}
form.addEventListener('click',e=>{const add=e.target.closest('[data-add-health]'),remove=e.target.closest('[data-remove-health]');if(add){addHealth(add.dataset.addHealth);form.dispatchEvent(new Event('change',{bubbles:true}));}if(remove){const key=remove.dataset.removeHealth,rows=getHealthRows(key);rows.splice(Number(remove.dataset.index),1);form.elements[key+'Entries'].value=JSON.stringify(rows);renderHealth(key);syncHealth(key);form.dispatchEvent(new Event('change',{bubbles:true}));}});
function healthInput(e){const row=e.target.closest('[data-health-key]');if(row)syncHealth(row.dataset.healthKey);}
form.addEventListener('input',healthInput);
form.addEventListener('change',e=>{healthInput(e);const key=e.target.name;if(healthSchemas[key]&&['있음','확인 필요'].includes(get(key))&&!getHealthRows(key).length)addHealth(key);});
window.addEventListener('health-restore',()=>{for(const key of Object.keys(healthSchemas)){if(!getHealthRows(key).length&&get(key+'Detail'))form.elements[key+'Entries'].value=JSON.stringify([{legacy:get(key+'Detail')}]);renderHealth(key);syncHealth(key);if(['있음','확인 필요'].includes(get(key))&&!getHealthRows(key).length)addHealth(key);}});
window.validateHealthEntries=()=>{for(const key of Object.keys(healthSchemas)){if(get(key)!=='있음')continue;const rows=getHealthRows(key);if(!rows.length)return '해당하는 건강 이력을 한 건 이상 추가해 주세요.';for(const row of rows){if(row.legacy)continue;if(key==='medicine'&&(!row.drug?.trim()||!row.duration?.trim()))return '복용 약의 종류와 기간을 적어주세요. 기억이 안 나면 그렇게 적어주셔도 돼요.';if(key==='recent'&&!row.reason?.trim())return '최근 3개월 방문마다 병원에 간 이유를 적어주세요.';if(key==='history'&&(!row.kind||!row.diagnosis?.trim()))return '입원·수술 구분과 병명 또는 증상을 적어주세요.';if(key!=='medicine'&&(!row.datePrecision||(row.datePrecision!=='기억 안 남'&&!row.date?.trim())))return '날짜를 적거나, 기억 안 남을 선택해 주세요.';}}return '';};

function healthReportDetail(key){
 if(get(key)==='없음')return '없음';
 const rows=healthSchemas[key]?getHealthRows(key):[];
 if(!rows.length)return [get(key),get(key+'Detail')].filter(Boolean).join('\n')||'미입력';
 return rows.map((row,index)=>{
  const lines=healthSchemas[key].fields.filter(([f])=>f!=='datePrecision').flatMap(([f])=>{
   let value=String(row[f]||'').trim();
   if(f==='date'){if(row.datePrecision==='기억 안 남')value=value?value+' (정확한 날짜 미상)':'날짜 미상';else if(row.datePrecision==='대략 기억해요'&&value)value+=' (대략)';}
   return value?[`${healthReportLabels[key][f]}: ${value}`]:[];
  });
  if(row.legacy)lines.push('기존 기록: '+row.legacy);
  return `이력 ${index+1}\n${lines.join('\n')||'상세 내용 미입력'}`;
 }).join('\n\n');
}
function healthReportText(){return ['고지 내용',get('name')?'고객명: '+get('name'):'',...qs.map(([key,title])=>`[${title}]\n${healthReportDetail(key)}`),'[추가 내용]\n'+(get('healthNote')||'없음')].filter(Boolean).join('\n\n');}
$('#summary').addEventListener('click',async e=>{
 const button=e.target.closest('#copyHealth');if(!button)return;
 const text=healthReportText(),output=$('#healthCopyStatus');button.disabled=true;
 try{await navigator.clipboard.writeText(text);output.textContent='고지 내용을 복사했습니다.';$('#healthCopyFallback').hidden=true;}
 catch{const box=$('#healthCopyFallback');box.value=text;box.hidden=false;box.focus();box.select();output.textContent='아래 내용을 길게 눌러 복사해 주세요.';}
 finally{button.disabled=false;}
});
