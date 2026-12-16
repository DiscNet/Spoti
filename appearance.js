/* VimoBr appearance — browser, personal, white and dark. */
(()=>{
 'use strict';
 const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)');
 // New preference namespace: disregard choices made before this release, once only.
 const MODE='vimo.appearance.v2.mode',PERSONAL='vimo.appearance.v2.personal',ACCENT='vimo.appearance.accent';
 // Fixed brand identity; legacy preferences cannot override it.
 const accent='purple';
 try{localStorage.removeItem(ACCENT)}catch{}
 const validMode=v=>['browser','user','light','dark'].includes(v)?v:'dark';
 const validTheme=v=>v==='light'?'light':'dark';
 function read(key){try{return localStorage.getItem(key)}catch{return null}}
 function write(key,value){try{localStorage.setItem(key,value)}catch{}}
 let mode=validMode(read(MODE)),personal=validTheme(read(PERSONAL));
 function resolve(mode,personal,dark){return mode==='browser'?(dark?'dark':'light'):mode==='user'?personal:mode}
 function sync(){
  const resolved=resolve(mode,personal,system.matches),changed=root.dataset.vimoTheme!==resolved||root.dataset.vimoAccent!==accent;
  root.dataset.vimoAccent=accent;
  root.dataset.vimoTheme=resolved;root.dataset.vimoThemeMode=mode;
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=(resolved==='light'?'#ffffff':'#000000');
  for(const el of document.querySelectorAll('[data-accent-toggle]')){el.hidden=true;el.disabled=true;}
  for(const el of document.querySelectorAll('[data-theme-mode]'))el.value=mode;
  for(const el of document.querySelectorAll('[data-theme-personal]'))el.value=personal;
  for(const el of document.querySelectorAll('[data-theme-personal-row]'))el.hidden=mode!=='user';
  for(const el of document.querySelectorAll('[data-theme-current]'))el.textContent=resolved==='light'?'Branco':'Escuro';
  for(const el of document.querySelectorAll('[data-theme-toggle]')){
   const label=resolved==='light'?'Ativar modo escuro':'Ativar modo branco';
   el.setAttribute('aria-label',label);el.title=label;
  }
  for(const el of document.querySelectorAll('[data-theme-policy]'))el.setAttribute('aria-pressed',String(el.dataset.themePolicy===mode));
  if(changed)document.dispatchEvent(new Event('vimo:theme'));
 }
 function setMode(value){mode=validMode(value);write(MODE,mode);if(mode==='light'||mode==='dark'){personal=mode;write(PERSONAL,personal)}sync()}
 function setPersonal(value){personal=validTheme(value);write(PERSONAL,personal);sync()}
 function toggleTheme(){setMode(resolve(mode,personal,system.matches)==='light'?'dark':'light')}
 function setAccent(){sync()}
 function cycleAccent(){sync()}
 window.VimoAppearance=Object.freeze({setMode,setPersonal,toggle:toggleTheme,setAccent,cycleAccent,get:()=>({mode,personal,accent,theme:resolve(mode,personal,system.matches)})});
 sync();
 if(system.addEventListener)system.addEventListener('change',()=>{if(mode==='browser')sync()});
 else system.addListener(()=>{if(mode==='browser')sync()});
 window.addEventListener('storage',e=>{if(e.key===MODE||e.key===PERSONAL||e.key===ACCENT||e.key===null){mode=validMode(read(MODE));personal=validTheme(read(PERSONAL));sync()}});
 document.addEventListener('DOMContentLoaded',()=>{
  document.addEventListener('change',e=>{if(e.target.matches('[data-theme-mode]'))setMode(e.target.value);else if(e.target.matches('[data-theme-personal]'))setPersonal(e.target.value)});
  document.addEventListener('click',e=>{
   const toggle=e.target.closest?.('[data-theme-toggle]');if(toggle){toggleTheme();return}
   const policy=e.target.closest?.('[data-theme-policy]');if(policy)setMode(policy.dataset.themePolicy);
  });
  sync();
 },{once:true});
})();
