const addressField=form.elements.address;
addressField.closest('label').insertAdjacentHTML('afterend','<button type="button" class="secondary" id="findAddress">주소 찾기</button><p id="addressStatus" role="status"></p>');
const addressDialog=document.createElement('dialog');addressDialog.id='addressDialog';addressDialog.innerHTML='<div class="dialog-head"><h2>주소 찾기</h2><button type="button" class="secondary" id="closeAddress">닫기</button></div><div id="postcodeFrame" style="height:65vh;min-height:400px"></div>';document.body.append(addressDialog);
$('#closeAddress').onclick=()=>addressDialog.close();
let postcodeLoading;
function loadPostcode(){
 if(window.kakao?.Postcode||window.daum?.Postcode)return Promise.resolve();
 if(postcodeLoading)return postcodeLoading;
 postcodeLoading=new Promise((resolve,reject)=>{const script=document.createElement('script');const timeout=setTimeout(()=>{script.remove();postcodeLoading=null;reject(new Error('주소 검색 연결을 확인해 주세요. 주소를 직접 입력할 수도 있습니다.'));},15000);script.src='https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';script.onload=()=>{clearTimeout(timeout);resolve();};script.onerror=()=>{clearTimeout(timeout);script.remove();postcodeLoading=null;reject(new Error('주소 검색을 불러오지 못했습니다. 주소를 직접 입력해 주세요.'));};document.head.append(script);});return postcodeLoading;
}
$('#findAddress').onclick=async()=>{
 const button=$('#findAddress');button.disabled=true;$('#addressStatus').textContent='';
 try{await loadPostcode();const Postcode=window.kakao?.Postcode||window.daum?.Postcode;if(!Postcode)throw new Error('주소 검색을 다시 시도해 주세요.');addressDialog.showModal();new Postcode({width:'100%',height:'100%',oncomplete:data=>{addressField.value=data.userSelectedType==='R'?data.roadAddress:data.jibunAddress;addressDialog.close();addressField.dispatchEvent(new Event('input',{bubbles:true}));addressField.focus();$('#addressStatus').textContent='상세주소를 이어서 입력해 주세요.';}}).embed($('#postcodeFrame'));}catch(e){$('#addressStatus').textContent=e.message;}finally{button.disabled=false;}
};
