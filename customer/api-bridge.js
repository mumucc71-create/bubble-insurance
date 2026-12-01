(()=>{
const endpoint='https://isnhhkqorpntnsepiixw.supabase.co/functions/v1/insurance-api';
const original=window.fetch.bind(window);let pending;
async function session(){
 const saved=sessionStorage.getItem('insurance-guest-session');if(saved){try{const data=JSON.parse(saved);if(data.expiresAt>Date.now())return data.token;}catch{}}
 if(!pending)pending=original(endpoint+'/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'연결을 확인해 주세요.');sessionStorage.setItem('insurance-guest-session',JSON.stringify(data));return data.token;}).finally(()=>pending=null);
 return pending;
}
window.fetch=async(input,options={})=>{
 if(typeof input!=='string'||!input.startsWith('/api/'))return original(input,options);
 let token;try{token=await session();}catch(e){return new Response(JSON.stringify({error:e.message}),{status:503});}
 const headers=new Headers(options.headers);headers.set('X-Customer-Session',token);
 const response=await original(endpoint+input,{...options,headers,credentials:'omit'});
 if(response.status===401)sessionStorage.removeItem('insurance-guest-session');
 return response;
};
})();
