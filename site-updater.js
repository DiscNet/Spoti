/* VimoBr release presentation — real deployment versions, no automatic reload. */
(()=>{
 'use strict';
 const build=document.querySelector('meta[name="vimo-build"]')?.content;
 const valid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 if(!valid(build))return;
 const storageKey='vimo.site-build.seen',dismissKey='vimo.site-build.dismissed';
 let latest=null,busy=false,lastCheck=0,active=null,exitTimer=0;
 const read=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
 const write=(key,v)=>{try{localStorage.setItem(key,v)}catch{}};
 const previous=read(storageKey);write(storageKey,build);
 const notice=document.createElement('aside');notice.id='vimo-release-notice';notice.className='vimo-release';notice.hidden=true;notice.setAttribute('aria-labelledby','vimo-release-title');
 notice.innerHTML='<div class="vr-visual" aria-hidden="true"><div class="vr-orbit vr-orbit-a"></div><div class="vr-orbit vr-orbit-b"></div><svg class="vr-mark" viewBox="0 0 144 104" fill="none"><defs><linearGradient id="vr-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7eaff"/><stop offset=".55" stop-color="#b58ae9"/><stop offset="1" stop-color="#694292"/></linearGradient></defs><rect x="28" y="10" width="88" height="84" rx="22" fill="#382348" stroke="url(#vr-metal)" stroke-width="1.2"/><rect x="34" y="16" width="76" height="72" rx="18" fill="#9c71ce" fill-opacity=".17" stroke="#f0d5ff" stroke-opacity=".42"/><path class="vr-wave" d="M43 53h14l7-17 10 31 9-25 5 11h13" stroke="url(#vr-metal)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path class="vr-spark" d="M99 21v8m-4-4h8" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></svg><span class="vr-visual-caption">VIMOBR<span> / </span>RELEASE</span></div><div class="vr-content"><div class="vr-top"><span class="vr-eyebrow"><i></i><span id="vr-state"></span></span><button type="button" class="vr-close" aria-label="Fechar aviso de atualização"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="vr-title-mask"><h2 id="vimo-release-title"></h2></div><p id="vr-description"></p><div class="vr-footer"><span id="vr-version"></span><button type="button" id="vr-action"><span></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button></div></div><div class="vr-cut" aria-hidden="true"></div><span class="vr-announcement" role="status" aria-live="polite"></span>';
 document.body.append(notice);
 const $=s=>notice.querySelector(s),button=$('#vr-action'),ann=$('.vr-announcement');
 function render(kind,version){
  clearTimeout(exitTimer);active={kind,version};
  notice.dataset.phase='enter';notice.dataset.kind=kind;
  $('#vr-state').textContent=kind==='available'?'NOVA VERSÃO DISPONÍVEL':'NOVA VERSÃO INSTALADA';
  $('#vimo-release-title').textContent=kind==='available'?'O VimoBr evoluiu.':'Tudo atualizado.';
  $('#vr-description').textContent=kind==='available'?'Uma nova versão do site está pronta. Atualize quando terminar o que estiver fazendo.':'Você já está na versão mais recente deste acesso.';
  $('#vr-version').textContent='BUILD / '+version.slice(0,7).toUpperCase();
  button.querySelector('span').textContent=kind==='available'?'Atualizar agora':'Continuar';
  notice.hidden=false;ann.textContent=kind==='available'?'Uma atualização do VimoBr está disponível.':'VimoBr atualizado.';
 }
 function close(){
  if(!active)return;
  if(active.kind==='available')write(dismissKey,active.version);
  notice.dataset.phase='exit';active=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='paused';
  exitTimer=setTimeout(()=>{notice.hidden=true;ann.textContent=''},reduced?0:240);
 }
 $('.vr-close').addEventListener('click',close);
 notice.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}});
 button.addEventListener('click',()=>{
  if(!active)return;
  if(active.kind==='installed'){close();return}
  const url=new URL(location.href);
  url.searchParams.set('vimo-build',active.version.slice(0,16));
  // Explicit action only; preserve pathname, other query parameters and hash.
  button.disabled=true;button.querySelector('span').textContent='Atualizando…';
  location.replace(url.href);
 });
 async function check(){
  if(busy||document.hidden||!navigator.onLine)return;
  if(Date.now()-lastCheck<10000)return;
  busy=true;lastCheck=Date.now();
  try{
   const response=await fetch('/site-version.json?_='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!response.ok)return;const info=await response.json();
   if(!valid(info.version)||info.version===build||info.version===latest)return;
   latest=info.version;
   if(read(dismissKey)!==latest)render('available',latest);
  }catch{}finally{busy=false}
 }
 // An existing visitor who opens a newer build sees the installed presentation once.
 if(valid(previous)&&previous!==build&&read(dismissKey)!==build)render('installed',build);
 // A dismissed available notice does not suppress confirmation after a manual update.
 else if(valid(previous)&&previous!==build&&read(dismissKey)===build){write(dismissKey,'');render('installed',build)}
 const current=new URL(location.href);
 if(current.searchParams.get('vimo-build')===build.slice(0,16)){current.searchParams.delete('vimo-build');try{history.replaceState(history.state,'',current.href)}catch{}}
 setInterval(check,45000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);window.addEventListener('online',check);
 check();
})();
