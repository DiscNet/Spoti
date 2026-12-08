(() => {
 'use strict';
 const home=document.getElementById('home');
 if(!home)return;
 const labels={
  pt:{play:'Jogar',online:'Online',invite:'Convidar amigo',tutorial:'Tutorial',settings:'Opções',credits:'Créditos',language:'Idioma do menu',exit:'Sair',back:'Voltar',unavailable:'Indisponível',localNote:'VERSÃO WEB · JOGO LOCAL'},
  en:{play:'Play',online:'Online',invite:'Invite friend',tutorial:'Tutorial',settings:'Settings',credits:'Credits',language:'Menu language',exit:'Exit',back:'Back',unavailable:'Unavailable',localNote:'WEB VERSION · LOCAL GAME'}
 };
 let lang='en';try{if(localStorage.getItem('jelly.menu.language')==='pt')lang='pt'}catch{}
 function applyLanguage(next){
  lang=next==='en'?'en':'pt';
  home.querySelector('.bopl-menu').dataset.language=lang;
  for(const el of document.querySelectorAll('[data-menu-text]'))el.textContent=labels[lang][el.dataset.menuText]||'';
  document.getElementById('bopl-language-label').textContent=lang==='pt'?'PT-BR':'EN';
  for(const b of document.querySelectorAll('[data-bopl-lang]'))b.setAttribute('aria-pressed',String(b.dataset.boplLang===lang));
  try{localStorage.setItem('jelly.menu.language',lang)}catch{}
 }
 for(const b of document.querySelectorAll('[data-bopl-lang]'))b.addEventListener('click',()=>applyLanguage(b.dataset.boplLang));
 const entries=[...home.querySelectorAll('.bopl-entry:not([disabled])')];
 function select(el){for(const b of entries)b.dataset.selected=String(b===el)}
 for(const el of entries){
  el.addEventListener('focus',()=>select(el));
  el.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){el.focus({preventScroll:true});select(el)}});
  el.addEventListener('pointerleave',()=>{if(entries.includes(document.activeElement))select(document.activeElement);else select(entries[0])});
 }
 new MutationObserver(()=>{if(!home.hidden){select(entries[0]);entries[0]?.focus({preventScroll:true})}}).observe(home,{attributes:true,attributeFilter:['hidden']});
 applyLanguage(lang);select(entries[0]);
})();
