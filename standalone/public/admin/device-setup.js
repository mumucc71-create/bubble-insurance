(()=>{
 const button=document.getElementById('download'),status=document.getElementById('downloadStatus');let csrf='';
 fetch('/api/admin/session',{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error('관리자 로그인이 필요합니다.');const session=await r.json();if(!session.isAdmin)throw new Error('관리자 권한이 없습니다.');csrf=session.csrfToken;button.disabled=false;status.textContent='집 노트북에서 한 번만 내려받으세요.';}).catch(e=>status.textContent=e.message);
 button.onclick=async()=>{
  button.disabled=true;status.textContent='연결 파일 준비 중…';
  try{
   const r=await fetch('/api/admin/v1/operator-login/device-credentials/home-laptop',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:'{}'});
   if(!r.ok){const data=await r.json();throw new Error(data.error||'다운로드하지 못했습니다.');}
   const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='home-laptop-connection.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   status.textContent='다운로드를 요청했습니다. 노트북 다운로드 폴더에서 home-laptop-connection.json을 확인하세요.';
  }catch(e){status.textContent=e.message+' 다운로드 폴더를 확인한 뒤 필요한 경우 재발급을 요청해 주세요.';}
 };
})();
