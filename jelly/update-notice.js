(()=> {
 const build=document.querySelector('meta[name="jelly-build"]')?.content;
 if(!/^[a-f0-9]{64}$/.test(build||''))return;
 const panel=document.getElementById('j-update-dialog'),button=document.getElementById('j-update-button');
 if(!panel||!button)return;
 let busy=false,latest=null;
 async function check(){
  if(busy||latest||document.hidden||!navigator.onLine)return;
  busy=true;
  try{
   const url=new URL('./version.json',location.href);url.searchParams.set('_',Date.now().toString());
   const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!response.ok)return;
   const info=await response.json();
   if(!/^[a-f0-9]{64}$/.test(info.version||'')||info.version===build)return;
   latest=info.version;panel.hidden=false;
  }catch{}finally{busy=false}
 }
 button.addEventListener('click',()=>{
  if(!latest)return;
  const url=new URL(location.href);url.searchParams.set('build',latest.slice(0,16));location.replace(url.href);
 });
 panel.addEventListener('keydown',e=>{if(e.target===button)e.stopPropagation()});
 setInterval(check,30000);
 document.addEventListener('visibilitychange',check);
 window.addEventListener('focus',check);
 window.addEventListener('online',check);
 check();
})();
