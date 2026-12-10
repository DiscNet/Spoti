(() => {
 'use strict';
 const links=[...document.querySelectorAll('[data-vimo-account]')];if(!links.length)return;
 const profilePage=document.body.dataset.page==='profile';
 let seq=0,last=0,avatarUrl=null,running=null;
 const initials=name=>name.trim().split(/\s+/).slice(0,2).map(x=>[...x][0]||'').join('').toUpperCase()||'V';
 function draw(state){
  if(avatarUrl){URL.revokeObjectURL(avatarUrl);avatarUrl=null}
  if(state?.avatar&&typeof state.avatar.base64==='string'&&state.avatar.base64.length<=2800000&&['image/jpeg','image/webp','image/gif'].includes(state.avatar.type)){
   try{const raw=atob(state.avatar.base64);avatarUrl=URL.createObjectURL(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:state.avatar.type}))}catch{}
  }
  for(const link of links){
   const authenticated=state?.authenticated===true,complete=authenticated&&state.complete!==false;
   const name=authenticated?String(state.name||state.username||'Perfil').slice(0,48):state?.unknown?'Perfil':'Conta';
   link.href=complete?'/perfil':'/login';link.dataset.state=authenticated?'signed-in':state?.unknown?'unknown':'signed-out';
   link.title=authenticated?'Meu perfil · '+name:state?.unknown?'Acessar conta':'Entrar na conta';
   link.setAttribute('aria-label',link.title);link.removeAttribute('aria-busy');
   const label=link.querySelector('[data-account-label]'),avatar=link.querySelector('[data-account-avatar]'),guest=link.querySelector('[data-account-guest]');
   label.textContent=name;guest.hidden=authenticated;avatar.hidden=!authenticated;avatar.replaceChildren();
   if(authenticated){
    avatar.dataset.shape=['round','soft','square'].includes(state.shape)?state.shape:'round';
    avatar.textContent=initials(name);
    const src=state.avatarUrl||avatarUrl;
    if(src){const img=document.createElement('img');img.alt='';img.decoding='async';img.src=src;img.addEventListener('error',()=>img.remove(),{once:true});avatar.append(img)}
   }
  }
 }
 async function fetchIdentity(){
  const call=async()=>{
   const r=await fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'summary'}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(35000)});
   if(r.status===401)return {authenticated:false};
   if(!r.ok)throw Error('Account temporarily unavailable');
   const state=await r.json();if(state.authenticated!==true)throw Error('Invalid account response');return state
  };
  return navigator.locks?.request?navigator.locks.request('vimo-session',call):call()
 }
 function sync(force=false){
  if(profilePage)return;
  if(running)return running;
  if(!force&&Date.now()-last<60000)return;
  last=Date.now();const id=++seq;
  running=fetchIdentity().then(state=>{if(id===seq)draw(state)}).catch(()=>{if(id===seq)draw({unknown:true})}).finally(()=>{running=null});
  return running
 }
 window.addEventListener('vimo:account-identity',e=>{++seq;draw(e.detail)});
 window.addEventListener('storage',e=>{
  if(e.key!=='vimo.account.changed')return;
  if(profilePage){if(e.newValue?.startsWith('logout:'))location.reload();return}
  ++seq;if(e.newValue?.startsWith('logout:'))draw({authenticated:false});else draw({unknown:true});
  const pending=running;Promise.resolve(pending).then(()=>sync(true))
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)sync(true)});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
 if(!profilePage)sync(true);
})();
