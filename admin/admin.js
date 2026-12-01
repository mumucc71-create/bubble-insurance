(()=>{
 const relayTest = new URLSearchParams(location.hash.slice(1)).get('relayTest');
 if (relayTest !== null) { runRelayTest(relayTest); return; }
// The diagnostic accepts only a public fixture. It never opens an insurer login.
async function runRelayTest(target) {
 const status = document.getElementById('connection');
 const error = document.getElementById('error');
 if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(target)) {
  status.textContent = '테스트 주소를 확인해 주세요.';
  return;
 }
 const button = document.createElement('button');
 button.type = 'button';
 button.textContent = '테스트 숫자 전송';
 status.textContent = '집 노트북 연결 시험';
 document.getElementById('insurerCards').append(button);
 const requestId = crypto.randomUUID();
 button.onclick = async () => {
  button.disabled = true;
  error.textContent = '';
  try {
   const response = await fetch(target + '/relay-test', {
    method:'POST', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(12000),
    body:JSON.stringify({requestId, fixture:'314159'})
   });
   const result = await response.json();
   if (!response.ok || result.received !== true || result.requestId !== requestId)
    throw new Error();
   status.textContent = '노트북 봇 수신 확인';
  } catch {
   error.textContent = '수신을 확인하지 못했습니다. 같은 요청으로 다시 확인할 수 있습니다.';
   button.disabled = false;
  }
 };
}
 const insurers=[['lotte','롯데손해보험'],['samsung','삼성화재'],['meritz','메리츠화재'],['db','DB손해보험'],['kb','KB손해보험'],['hyundai','현대해상'],['hanwha','한화손해보험'],['heungkuk','흥국화재'],['hana','하나손해보험']];
 const prefix='/api/admin/v1/operator-login',clientId=crypto.randomUUID(),cards=new Map(),error=document.getElementById('error');let csrf='',timer,stopped=false,offset=0;
 async function request(path,options={}){const res=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),...options});const data=await res.json();if(!res.ok){if([401,403].includes(res.status))stopped=true;throw Error(data.error||'연결을 확인해 주세요.');}return data;}
 const post=(path,body)=>request(path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,...(body.deliveryId?{'Idempotency-Key':body.deliveryId}:{})},body:JSON.stringify(body)});
 const binding=r=>({deviceId:r.deviceId,insurerId:r.insurerId,loginSessionId:r.loginSessionId,clientId,source:'manual_entry'});
 for(const [id,name] of insurers){
  const section=document.createElement('section');section.className='insurer-card';const title=document.createElement('h3');title.textContent=name;
  const customerToggle=document.createElement('button');customerToggle.type='button';customerToggle.textContent='고객정보';
  const customerPanel=document.createElement('div');customerPanel.hidden=true;customerPanel.id=id+'-customer';customerToggle.setAttribute('aria-controls',customerPanel.id);customerToggle.setAttribute('aria-expanded','false');
  const status=document.createElement('p');status.className='row-status';status.setAttribute('role','status');const form=document.createElement('form'),input=document.createElement('input'),button=document.createElement('button');form.className='insurer-row';input.inputMode='numeric';input.autocomplete='off';input.maxLength=12;input.placeholder='인증번호';input.setAttribute('aria-label',name+' 내 로그인 인증번호');button.textContent='입력';button.type='submit';form.append(title,input,customerToggle,button);
  const customerForm=document.createElement('form');customerForm.className='customer-form';customerForm.autocomplete='off';for(const [key,label,max] of [['name','이름',60],['rrn','주민등록번호',14],['phone','연락처',13],['job','직업',100],['address','주소',300]]){const l=document.createElement('label'),i=document.createElement('input');l.textContent=label;i.name=key;i.required=true;i.maxLength=max;if(key==='rrn'||key==='phone')i.inputMode='numeric';l.append(i);customerForm.append(l);}
  const customerSend=document.createElement('button');customerSend.type='submit';customerSend.textContent=name+'에 고객정보 전달';customerSend.className='wide';customerForm.append(customerSend);const customerStatus=document.createElement('p'),jobs=document.createElement('div');customerStatus.setAttribute('role','status');customerPanel.append(customerForm,customerStatus,jobs);section.append(form,status,customerPanel);document.getElementById('insurerCards').append(section);
  const c={input,button,status,target:null,intent:null,previous:null,sending:false,deliveryId:null,notice:'',revision:null,dirty:false,edit:0,saveTimer:null,customerForm,customerSend,customerStatus,jobs,batchId:null,submitting:false};cards.set(id,c);
  customerToggle.addEventListener('click',()=>{customerPanel.hidden=!customerPanel.hidden;customerToggle.setAttribute('aria-expanded',String(!customerPanel.hidden));if(!customerPanel.hidden)customerForm.elements.name.focus();});setupCustomer(c,id);
  input.addEventListener('input',()=>{input.value=input.value.replace(/[^0-9]/g,'').slice(0,12);c.dirty=true;c.edit++;c.status.textContent='입력 저장 중';clearTimeout(c.saveTimer);c.saveTimer=setTimeout(()=>saveInput(c,id,false),500);controls();});
  form.addEventListener('submit',async e=>{e.preventDefault();clearTimeout(c.saveTimer);if(!/^\d{4,12}$/.test(input.value))return;await saveInput(c,id,true);});

 }
 function controls(){for(const c of cards.values()){c.input.disabled=stopped;c.button.disabled=stopped||c.sending||!/^\d{4,12}$/.test(c.input.value);c.customerSend.disabled=stopped||c.submitting||!csrf;}}
 async function saveInput(c,id,confirmed){
  if(c.sending||!csrf){c.saveTimer=setTimeout(()=>saveInput(c,id,confirmed),600);return;}if(stopped)return;
  c.sending=true;const edit=c.edit,code=c.input.value,revision=crypto.randomUUID();controls();
  try{const result=await post(prefix+'/manual-inputs',{insurerId:id,baseRevision:c.revision,revision,code,confirmed});if(result.revision!==revision||result.code!==code)throw Error('입력 저장 확인 실패');c.revision=result.revision;if(edit===c.edit){c.dirty=false;c.status.textContent=confirmed?'입력 확인됨':'입력 저장됨';}}
  catch(e){c.status.textContent=e.message;try{const fresh=await request(prefix+'/manual-inputs');c.revision=fresh.entries.find(r=>r.insurerId===id)?.revision||null;}catch{}}
  finally{c.sending=false;controls();}
 }
 async function poll(){clearTimeout(timer);if(stopped)return;try{const session=await request('/api/admin/session');if(!session.isAdmin)throw Error('관리자 로그인이 필요합니다.');csrf=session.csrfToken;
  const before=new Map([...cards].map(([id,c])=>[id,{edit:c.edit,revision:c.revision}]));const saved=await request(prefix+'/manual-inputs');for(const [id,c] of cards){if(c.sending||c.dirty||document.activeElement===c.input||before.get(id).edit!==c.edit||before.get(id).revision!==c.revision)continue;const r=saved.entries.find(r=>r.insurerId===id);c.revision=r?.revision||null;c.input.value=r?.code||'';c.status.textContent=r?.code?(r.confirmed?'입력 확인됨':'입력 저장됨'):'';}
  const official=await request(prefix+'/official-progress');const labels={login:'롯데 로그인 진행 중',verification:'롯데 공식 창에서 직접 인증해 주세요',signed_in:'롯데 로그인 완료',idle:'롯데 로그인 대기'};const reasons={window_closed:'인증 창 닫힘',expired:'인증 만료',window_changed:'인증 창 변경',browser_error:'브라우저 연결 오류'};const last=official.last;document.getElementById('connection').textContent=last?[labels[last.stage],reasons[last.reason]].filter(Boolean).join(' · '):'롯데 로그인 대기';const work=await request('/api/admin/v1/customer-work');for(const [id,c] of cards){c.jobs.replaceChildren();for(const j of work.jobs.filter(j=>j.insurerId===id).slice(0,3)){const line=document.createElement('p');line.textContent='고객정보 · '+({queued:'봇 전달 대기',processing:'봇에서 처리 중',completed:'완료',failed:'처리 실패',expired:'대기 만료'}[j.state]||j.state);c.jobs.append(line);}}
 }catch(e){error.textContent=e.message;}finally{controls();if(!stopped)timer=setTimeout(poll,2000);}}
 function setupCustomer(c,id){const form=c.customerForm;form.elements.rrn.addEventListener('input',e=>{const v=e.target.value.replace(/\D/g,'').slice(0,13);e.target.value=v.length>6?v.slice(0,6)+'-'+v.slice(6):v;});form.elements.phone.addEventListener('input',e=>{const v=e.target.value.replace(/\D/g,'').slice(0,11),n=v.startsWith('02')?2:3;e.target.value=v.length>n+4?v.slice(0,n)+'-'+v.slice(n,-4)+'-'+v.slice(-4):v.length>n?v.slice(0,n)+'-'+v.slice(n):v;});
 form.addEventListener('input',()=>{c.batchId=null;});form.addEventListener('submit',async e=>{e.preventDefault();if(c.submitting)return;const status=c.customerStatus;c.submitting=true;controls();c.batchId??=crypto.randomUUID();const customer=Object.fromEntries(['name','rrn','phone','job','address'].map(k=>[k,form.elements[k].value]));for(const el of form.elements)el.disabled=true;try{await post('/api/admin/v1/customer-work',{batchId:c.batchId,deviceId:'home-laptop',insurerIds:[id],customer});status.textContent='봇에 전달 대기 중입니다.';form.reset();c.batchId=null;}catch(e){status.textContent=e.message;}finally{for(const k of Object.keys(customer))customer[k]='';for(const el of form.elements)el.disabled=false;c.submitting=false;controls();}});
 }
 window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);for(const c of cards.values()){clearTimeout(c.saveTimer);c.input.value='';c.customerForm.reset();}});window.addEventListener('pageshow',e=>{if(e.persisted){stopped=false;poll();}});controls();poll();
})();
