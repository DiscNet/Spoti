/* Optical Lab 09: mount the exact standalone source in a locally isolated viewport. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),panel=$('panel-liquid-glass-lab'),host=$('lg09-frame-host'),copy=$('lg-copy'),feedback=$('lg-feedback'),field=$('lg-export'),retry=$('lg09-retry');
if(!panel||!host)return;
const SOURCE='/assets/liquid-glass-lab-09.html';
const responsive="html,body{min-width:0;max-width:100%;overflow-x:clip}\n.shell,.layout,.stage,.side{min-width:0;max-width:100%}\n.layout{grid-template-columns:minmax(0,1fr) minmax(0,clamp(260px,25.8vw,378px))}\n.side{overflow-wrap:anywhere}\n.top,.brand,.actions{min-width:0}\nfooter{flex-wrap:wrap;gap:10px}\n@media(max-width:880px){.layout{grid-template-columns:minmax(0,1fr)}.stage{position:relative;top:auto;height:clamp(215px,54svh,440px);box-shadow:none}}\n@media(max-width:620px){.top{height:auto;min-height:52px;gap:4px;padding-inline:0}.brand{gap:5px}.actions{gap:5px}.status{display:none}.logo{width:24px;height:24px}h1{font-size:16px}.compare{width:36px;padding:0}.compare span{display:none}.square,.actions .square{width:36px;height:36px}.side{padding-inline:12px}.seg button{font-size:11px;gap:3px}.seg button svg{width:14px;height:14px}.gauges,.switches{grid-template-columns:minmax(0,1fr)}}\n@media(max-height:430px) and (min-width:621px){.layout{grid-template-columns:minmax(0,1fr) minmax(220px,32vw)}.stage{position:relative;top:auto;height:max(180px,calc(100svh - 66px))}.side{padding-inline:10px}.seg button{font-size:11px;gap:3px}}\n.focus .stage{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;z-index:20}";
let raw=null,frame=null,loading=null,loaded=false;
const visible=()=>!panel.hidden&&!document.hidden;
const signal=()=>{if(frame&&loaded)frame.contentWindow?.postMessage({type:'vimo-glass-lab-visibility',active:visible()},'*')};
function embedded(source){
 // The standalone artifact remains byte-for-byte unchanged; only its embedded viewport is adapted.
 const bridge="let embedActive=true;\nwindow.addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='vimo-glass-lab-visibility'||typeof e.data.active!=='boolean')return;embedActive=e.data.active;if(embedActive)invalidate(true);else pause()});\n";
 return source.replace('</style>',responsive+'\n</style>')
  .replace('function wake(){',bridge+'function wake(){')
  .replace('if(!frame&&!document.hidden&&stageVisible)frame=requestAnimationFrame(tick);','if(!frame&&!document.hidden&&stageVisible&&embedActive)frame=requestAnimationFrame(tick);')
  .replace('frame=0;if(!stageVisible||document.hidden)return;','frame=0;if(!stageVisible||document.hidden||!embedActive)return;')
  .replace('if(queued&&stageVisible&&!document.hidden)flush();','if(queued&&stageVisible&&!document.hidden&&embedActive)flush();');
}
async function mount(){
 if(frame||!visible())return;
 if(loading)return loading;
 retry.hidden=true;feedback.textContent='';
 loading=(async()=>{
  try{
   if(!raw){const res=await fetch(SOURCE,{cache:'force-cache',credentials:'omit'});if(!res.ok)throw Error('HTTP '+res.status);const value=await res.text();if(!value.includes('Optical Lab 09')||!value.includes('</style>'))throw Error('Invalid lab source');raw=value}
   copy.disabled=false;
   if(!visible())return;
   const el=document.createElement('iframe');
   el.title='Liquid Glass — Optical Lab 09';el.setAttribute('sandbox','allow-scripts allow-popups');el.setAttribute('referrerpolicy','no-referrer');
   el.addEventListener('load',()=>{loaded=true;signal();},{once:true});
   frame=el;el.srcdoc=embedded(raw);host.replaceChildren(el);
  }catch{feedback.textContent='Não foi possível abrir o laboratório. Tente novamente.';retry.hidden=false;}
  finally{loading=null}
 })();
 return loading;
}
async function copyHTML(){
 if(!raw)return;
 try{await navigator.clipboard.writeText(raw);field.hidden=true;feedback.textContent='HTML original completo copiado.'}
 catch{field.value=raw;field.hidden=false;field.focus();field.select();feedback.textContent='Código selecionado. Copie manualmente.'}
}
copy.addEventListener('click',copyHTML);retry.addEventListener('click',mount);
function sync(){if(visible())mount();signal()}
document.addEventListener('spoti:tool',sync);document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',sync);
sync();
})();
