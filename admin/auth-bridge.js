(()=>{
const url='https://isnhhkqorpntnsepiixw.supabase.co',key='sb_publishable_W1o4IMAHrP00Os2XGOKJ9Q_rWcXJLpe',api=url+'/functions/v1/insurance-api';
const original=window.fetch.bind(window);let token='',timer;
window.fetch=(path,options={})=>{if(typeof path!=='string'||!path.startsWith('/api/'))return original(path,options);const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+token);return original(api+path,{...options,headers,credentials:'omit'});};
async function logout(){if(token)await original(url+'/auth/v1/logout',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token}});token='';clearTimeout(timer);location.reload();}
document.getElementById('logout').onclick=e=>{e.preventDefault();logout();};
document.getElementById('loginForm').onsubmit=async e=>{
 e.preventDefault();const button=e.target.querySelector('button'),message=document.getElementById('loginError');button.disabled=true;message.textContent='확인 중입니다.';
 try{
  const response=await original(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('email').value.trim(),password:document.getElementById('password').value})});
  document.getElementById('password').value='';const data=await response.json();if(!response.ok)throw Error('이메일과 비밀번호를 확인해 주세요.');token=data.access_token;
  const check=await window.fetch('/api/admin/session');if(!check.ok){token='';throw Error('이 계정의 관리자 연결이 아직 완료되지 않았습니다.');}
  document.getElementById('login').hidden=true;document.querySelector('main').hidden=false;
  const script=document.createElement('script');script.src='admin.js';document.body.append(script);
  timer=setTimeout(logout,Math.min(data.expires_in*1000,3600000));
 }catch(error){message.textContent=error.message;}finally{button.disabled=false;}
};
})();
