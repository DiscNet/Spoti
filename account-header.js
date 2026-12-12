(() => {
 'use strict';
 const links=[...document.querySelectorAll('[data-vimo-account]')];if(!links.length)return;
 const profilePage=document.body.dataset.page==='profile',cache=window.VimoAccountPresentation;
 let seq=0,last=0,running=null,display=null,retry=0;
 const initials=name=>name.trim().split(/\s+/).slice(0,2).map(x=>[...x][0]||'').join('').toUpperCase()||'V';
 function draw(state){
  display=state;
  const authenticated=state?.authenticated===true,complete=authenticated&&state.complete!==false;
  const name=authenticated?String(state.name||state.username||'Perfil').slice(0,48):state?.unknown?'Perfil':'Conta';
  const src=authenticated?(state.avatarUrl||state.avatarData||''):'';
  for(const link of links){
   link.href=complete?'/perfil':'/login';link.dataset.state=authenticated?'signed-in':state?.unknown?'unknown':'signed-out';
   const admin=complete&&state.isAdmin===true;
   link.dataset.role=admin?'admin':'member';
   let shield=link.querySelector('[data-account-admin]');
   if(!shield){shield=document.createElement('span');shield.setAttribute('data-account-admin','');shield.setAttribute('aria-hidden','true');shield.textContent='◆';link.append(shield)}
   shield.hidden=!admin;
   link.title=authenticated?'Meu perfil · '+name+(admin?' · Administrador':''):state?.unknown?'Acessar conta':'Entrar na conta';
   link.setAttribute('aria-label',link.title);link.removeAttribute('aria-busy');
   const label=link.querySelector('[data-account-label]'),avatar=link.querySelector('[data-account-avatar]'),guest=link.querySelector('[data-account-guest]');
   if(label.textContent!==name)label.textContent=name;guest.hidden=authenticated;avatar.hidden=!authenticated;
   if(!authenticated){avatar.replaceChildren();delete avatar.dataset.identity;continue}
   const shape=['round','soft','square'].includes(state.shape)?state.shape:'round';
   const key=JSON.stringify([name,shape,src]);if(avatar.dataset.identity===key)continue;
   avatar.dataset.identity=key;avatar.dataset.shape=shape;avatar.textContent=initials(name);
   if(src){const img=document.createElement('img');img.alt='';img.decoding='async';img.src=src;img.addEventListener('error',()=>{img.remove();delete avatar.dataset.identity;if(src.startsWith('data:'))cache?.clear()},{once:true});avatar.append(img)}
  }
 }
 function confirm(state){
  if(state?.authenticated!==true||state.complete===false){cache?.clear();draw(state);return}
  const cached=cache?.save(state);
  let avatarData=cached?.avatarData;
  if(!avatarData&&state.avatar&&['image/jpeg','image/webp','image/gif'].includes(state.avatar.type)&&typeof state.avatar.base64==='string'&&state.avatar.base64.length<=2800000)avatarData='data:'+state.avatar.type+';base64,'+state.avatar.base64;
  draw({...state,avatarData});
 }
 async function fetchIdentity(){
  const call=async()=>{
   const saved=cache?.read(),cachedAvatarVersion=saved?.avatarData?saved.avatarVersion:undefined;
   const r=await fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'summary',cachedAvatarVersion}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(22000)});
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
  clearTimeout(retry);last=Date.now();const id=++seq;
  running=fetchIdentity().then(state=>{if(id===seq)confirm(state)}).catch(()=>{
   if(id!==seq)return;
   const cached=cache?.read();if(cached)draw(cached);else draw({unknown:true});
   if(!document.hidden)retry=setTimeout(()=>sync(true),15000);
  }).finally(()=>{running=null});
  return running
 }
 window.addEventListener('vimo:account-identity',e=>{++seq;confirm(e.detail)});
 window.addEventListener('storage',e=>{
  if(e.key!=='vimo.account.changed'&&e.key!==null)return;
  cache?.clear();++seq;clearTimeout(retry);
  if(profilePage){if(e.newValue?.startsWith('logout:')||e.newValue?.startsWith('login:')||e.key===null){draw({authenticated:false});location.reload()}return}
  if(e.newValue?.startsWith('logout:'))draw({authenticated:false});else draw({unknown:true});
  Promise.resolve(running).then(()=>sync(true))
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){if(!cache?.read())draw({unknown:true});sync(true)}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
 const cached=cache?.read();if(cached)draw(cached);
 if(!profilePage)sync(true);
})();
