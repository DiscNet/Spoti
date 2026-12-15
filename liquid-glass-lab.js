/* One locked v09 lens, original workspace, shape and position controls and complete HTML export. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),panel=$('panel-liquid-glass-lab'),host=$('lg09-frame-host'),copy=$('lg-copy'),feedback=$('lg-feedback'),field=$('lg-export'),retry=$('lg09-retry'),xInput=$('lg-x'),yInput=$('lg-y');
if(!panel||!host)return;
const SOURCE='/assets/liquid-glass-effect-09.html?v=3';
let raw=null,frame=null,loading=null,loaded=false,x=50,y=50,shape='pill';
const shapes=['pill','rounded','circle','square'];
const visible=()=>!panel.hidden&&!document.hidden;
const limit=v=>Math.max(0,Math.min(100,Math.round(Number(v)||0)));
function send(data){if(frame&&loaded)frame.contentWindow?.postMessage(data,'*')}
function signal(){send({type:'vimo-glass-lab-visibility',active:visible()})}
function position(a,b,notify=true){x=limit(a);y=limit(b);xInput.value=String(x);yInput.value=String(y);$('lg-x-value').textContent=x+'%';$('lg-y-value').textContent=y+'%';if(notify)send({type:'vimo-glass-set-position',x,y})}
function selectShape(value,notify=true){if(!shapes.includes(value))return;shape=value;for(const name of shapes)$('lg-shape-'+name).setAttribute('aria-pressed',String(name===shape));if(notify)send({type:'vimo-glass-set-shape',shape})}
function exportHTML(){return raw.replace('<body data-x="50" data-y="50" data-shape="pill">','<body data-x="'+x+'" data-y="'+y+'" data-shape="'+shape+'">')}
function copyState(state,label,detail){copy.dataset.copyState=state;$('lg-copy-label').textContent=label;$('lg-copy-detail').textContent=detail;$('lg-copy-action').textContent=state==='success'?'Copiado':state==='manual'?'Selecionar':'Copiar'}
async function mount(){
 if(frame||!visible())return;if(loading)return loading;
 retry.hidden=true;feedback.textContent='';
 loading=(async()=>{try{
  if(!raw){const res=await fetch(SOURCE,{cache:'force-cache',credentials:'omit'});if(!res.ok)throw Error('HTTP '+res.status);const value=await res.text();if(!value.includes('VimoBR Optical Lab 09: single locked Clear lens')||!value.includes('function makeGPU()'))throw Error('Invalid glass');raw=value}
  copy.disabled=false;if(!visible())return;
  const el=document.createElement('iframe');el.title='Lente Liquid Glass 09';el.setAttribute('sandbox','allow-scripts');el.setAttribute('referrerpolicy','no-referrer');
  el.addEventListener('load',()=>{loaded=true;signal();position(x,y);selectShape(shape);syncMotion()},{once:true});
  frame=el;el.srcdoc=exportHTML();host.replaceChildren(el);
 }catch{feedback.textContent='Não foi possível carregar o vidro.';retry.hidden=false}finally{loading=null}})();
 return loading;
}
async function copyHTML(){if(!raw)return;const value=exportHTML();try{await navigator.clipboard.writeText(value);field.hidden=true;copyState('success','Efeito copiado','Pronto para colar na sua IA');feedback.textContent='HTML completo do efeito copiado.'}catch{field.value=value;field.hidden=false;field.focus();field.select();copyState('manual','Copiar manualmente','Código selecionado abaixo');feedback.textContent='Código selecionado. Copie manualmente.'}}
copy.addEventListener('click',copyHTML);retry.addEventListener('click',mount);
xInput.addEventListener('input',()=>position(xInput.value,y));yInput.addEventListener('input',()=>position(x,yInput.value));$('lg-reset').addEventListener('click',()=>position(50,50));
window.addEventListener('message',e=>{if(!frame||e.source!==frame.contentWindow)return;const d=e.data;if(d?.type==='vimo-glass-position'&&Number.isFinite(d.x)&&Number.isFinite(d.y))position(d.x,d.y,false);if(d?.type==='vimo-glass-renderer'&&['WebGL','Canvas 2D'].includes(d.renderer))$('lg-renderer').textContent=d.renderer});
for(const name of shapes)$('lg-shape-'+name).addEventListener('click',()=>selectShape(name));
function syncMotion(){send({type:'vimo-glass-motion',paused:document.documentElement?.dataset.motion==='paused'||document.documentElement?.dataset.devMotion==='off'})}
function sync(){if(visible())mount();signal();syncMotion()}
document.addEventListener('spoti:tool',sync);document.addEventListener('visibilitychange',sync);window.addEventListener('pageshow',sync);document.addEventListener('spoti:motion',syncMotion);position(50,50,false);selectShape('pill',false);sync();
})();
