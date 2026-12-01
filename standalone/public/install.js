// Installation never caches personal data or insurance results.
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();installPrompt=event;
 if(document.getElementById('installCustomerApp'))return;
 const button=document.createElement('button');button.id='installCustomerApp';button.type='button';button.className='secondary';button.textContent='앱 설치';
 button.onclick=async()=>{if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;button.remove();};
 document.querySelector('header').append(button);
});
