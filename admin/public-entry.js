// Public UI only. Privileged APIs keep their existing server authorization checks.
(()=>{
const api='https://isnhhkqorpntnsepiixw.supabase.co/functions/v1/insurance-api',original=window.fetch.bind(window);
window.fetch=async(path,options={})=>{
 if(typeof path!=='string'||!path.startsWith('/api/'))return original(path,options);
 const response=await original(api+path,{...options,credentials:'omit'});
 if(response.status===401||response.status===403){
  document.getElementById('connection').textContent='관리자 화면 · 서버 기능 미연결';
  return new Response(JSON.stringify({error:'화면은 열렸습니다. 고객정보 조회와 서버 전송은 아직 연결되지 않았습니다.'}),{status:response.status,headers:{'Content-Type':'application/json'}});
 }
 return response;
};
})();
