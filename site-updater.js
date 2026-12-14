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
 notice.innerHTML='<div class="vr-mast"><div class="vr-brand"><img src="/assets/vimo-ondas.png" width="24" height="24" alt=""><b>VimoBr<span>.</span></b></div><span class="vr-kicker">ATUALIZAÇÕES</span><button type="button" class="vr-close" aria-label="Fechar aviso de atualização"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="vr-feature"><div class="vr-optics" aria-hidden="true"><div class="vr-object"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><g class="vr-sync"><path d="M37 18a14 14 0 0 0-24-5l-3 4m0-9v9h9M11 30a14 14 0 0 0 24 5l3-4m0 9v-9h-9"/></g><g class="vr-check"><path d="m13 24 8 8 15-17"/></g></svg></div></div><div class="vr-content"><div class="vr-eyebrow"><i aria-hidden="true"></i><span id="vr-state"></span></div><h2 id="vimo-release-title"></h2><p id="vr-description"></p></div></div><div class="vr-bottom"><div class="vr-version-line"><span class="vr-version-label" id="vr-version-label">NOVA VERSÃO</span><span id="vr-version"></span><span id="vr-previous" hidden></span><time id="vr-built-at" hidden></time></div><button type="button" id="vr-action"><span></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button></div><span class="vr-announcement" role="status" aria-live="polite"></span>';
 document.body.append(notice);
 const $=s=>notice.querySelector(s),button=$('#vr-action'),ann=$('.vr-announcement');
 function showPublicationDate(value){
  const date=$('#vr-built-at');
  date.hidden=true;date.textContent='';
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))return;
  const parsed=new Date(value);
  if(!Number.isFinite(parsed.getTime()))return;
  date.dateTime=parsed.toISOString();
  date.textContent='Build de '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(parsed);
  date.hidden=false;
 }
 function render(kind,version,builtAt){
  clearTimeout(exitTimer);active={kind,version};notice.inert=false;button.disabled=false;
  notice.dataset.phase='enter';notice.dataset.kind=kind;
  $('#vr-state').textContent=kind==='available'?'Nova versão disponível':'Nova versão instalada';
  $('#vimo-release-title').textContent=kind==='available'?'Uma nova versão.':'Tudo em dia.';
  $('#vr-description').textContent=kind==='available'?'A nova versão está pronta. Conclua seu trabalho antes de recarregar a página.':'Você já está navegando na versão mais recente do VimoBr.';
  $('#vr-version-label').textContent=kind==='available'?'NOVA VERSÃO':'VERSÃO ATUAL';
  $('#vr-version').textContent=version.slice(0,7).toUpperCase();
  const from=kind==='available'?build:previous;
  $('#vr-previous').hidden=!valid(from)||from===version;
  $('#vr-previous').textContent=valid(from)&&from!==version?(kind==='available'?'Em uso: ':'Versão anterior: ')+from.slice(0,7).toUpperCase():'';
  showPublicationDate(builtAt);
  button.querySelector('span').textContent=kind==='available'?'Atualizar agora':'Continuar';
  notice.hidden=false;ann.textContent=kind==='available'?'Uma atualização do VimoBr está disponível.':'VimoBr atualizado.';
 }
 function close(){
  if(!active)return;
  if(active.kind==='available')write(dismissKey,active.version);
  notice.dataset.phase='exit';notice.inert=true;active=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='paused'||document.documentElement.dataset.devMotion==='off';
  exitTimer=setTimeout(()=>{notice.hidden=true;ann.textContent=''},reduced?0:220);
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
   if(!valid(info.version))return;
   if(info.version===build){if(active?.kind==='installed'&&active.version===build)showPublicationDate(info.builtAt);return}
   if(info.version===latest)return;
   latest=info.version;
   if(read(dismissKey)!==latest)render('available',latest,info.builtAt);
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
