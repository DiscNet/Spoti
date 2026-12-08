(() => {
 'use strict';
 const home=document.getElementById('home');if(!home)return;
 const labels={
  pt:{play:'Jogar',online:'Online',invite:'Convidar amigo',tutorial:'Tutorial',settings:'Opções',credits:'Créditos',language:'Idioma do menu',exit:'Sair',back:'Voltar',unavailable:'Indisponível'},
  en:{play:'Play',online:'Online',invite:'Invite friend',tutorial:'Tutorial',settings:'Settings',credits:'Credits',language:'Menu language',exit:'Exit',back:'Back',unavailable:'Unavailable'}
 };
 const widths={'play-en':192,online:274,'invite-en':556,tutorial:373,'settings-en':370,'credits-en':317,'language-en':96,'exit-en':167,'play-pt':239,'invite-pt':645,'settings-pt':294,'credits-pt':370,'language-pt':228,'exit-pt':168};
 const loading=new Map();let revision=0;
 function loadArt(key){
  if(!loading.has(key)){
   const image=new Image();image.src='./assets/menu/label-'+key+'.png';
   loading.set(key,image.decode().then(()=>({url:image.src,ratio:image.naturalWidth/image.naturalHeight})).catch(()=>null))
  }
  return loading.get(key)
 }
 function labelArt(el,text,key,version){
  el.textContent=text;
  if(!home.contains(el)||!widths[key])return;
  loadArt(key).then(asset=>{
   if(!asset||version!==revision||!el.isConnected)return;
   const accessible=document.createElement('span');accessible.className='bopl-label-text';accessible.textContent=text;
   const art=document.createElement('span');art.className='bopl-letter-art';art.setAttribute('aria-hidden','true');
   art.style.setProperty('--label-image','url("'+asset.url+'")');art.style.setProperty('--label-ratio',String(asset.ratio||widths[key]/84));
   el.replaceChildren(accessible,art);
  })
 }
 let lang='en';try{if(localStorage.getItem('jelly.menu.language')==='pt')lang='pt'}catch{}
 function applyLanguage(next){
  lang=next==='pt'?'pt':'en';const version=++revision;
  home.querySelector('.bopl-menu').dataset.language=lang;
  for(const el of document.querySelectorAll('[data-menu-text]')){
   const key=el.dataset.menuText,text=labels[lang][key]||'';
   labelArt(el,text,['online','tutorial'].includes(key)?key:key+'-'+lang,version)
  }
  labelArt(document.getElementById('bopl-language-label'),lang==='pt'?'PT-BR':'EN','language-'+lang,version);
  for(const b of document.querySelectorAll('[data-bopl-lang]'))b.setAttribute('aria-pressed',String(b.dataset.boplLang===lang));
  try{localStorage.setItem('jelly.menu.language',lang)}catch{}
 }
 for(const b of document.querySelectorAll('[data-bopl-lang]'))b.addEventListener('click',()=>applyLanguage(b.dataset.boplLang));
 const entries=[...home.querySelectorAll('.bopl-entry:not([disabled])')];
 function select(el){if(!entries.includes(el))return;for(const b of entries)b.dataset.selected=String(b===el)}
 for(const el of entries){
  el.addEventListener('focus',()=>select(el));
  el.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){el.focus({preventScroll:true});select(el)}});
  el.addEventListener('pointerdown',()=>select(el));
 }
 new MutationObserver(()=>{if(!home.hidden){select(entries[0]);entries[0]?.focus({preventScroll:true})}}).observe(home,{attributes:true,attributeFilter:['hidden']});
 applyLanguage(lang);select(entries[0]);
})();
