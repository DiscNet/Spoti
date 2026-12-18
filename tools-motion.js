/* Motion V2: immediate state changes and compositor-only interaction feedback. */
(()=>{
 'use strict';
 if(!document.body.classList.contains('vimo-workspace'))return;
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)'),compact=matchMedia('(max-width:760px),(pointer:coarse)');
 const scope='#work-main,#studio-header,#work-picker,#work-finder,#vimo-side-menu,#ai-panel,#music-dock';
 const buttons='button,a[href],[role="button"],input[type="button"],input[type="submit"],summary,label[for]';
 const lists='#work-options,#work-matches,#spotify-search-results,#youtube-search-results,#lab-search-results,#ai-messages,#ai-history-list';
 const ease='cubic-bezier(.18,.78,.22,1)',motions=new Map(),pressed=new Map();
 const enabled=()=>root.dataset.motion==='playing'&&!document.hidden&&!reduce.matches;
 const visible=el=>el?.isConnected&&!el.closest('[hidden]')&&el.getClientRects().length>0;
 const limit=()=>compact.matches?8:15;
 function stop(el){window.VimoMotion?.stopWipe(el);const a=motions.get(el);if(a){motions.delete(el);a.cancel()}}
 function animate(el,frames,opts={}){
  if(!enabled()||!visible(el)||typeof el.animate!=='function')return;
  stop(el);while(motions.size>=limit())stop(motions.keys().next().value);
  let a;try{a=el.animate(frames,{duration:250,easing:ease,...opts})}catch{return}
  motions.set(el,a);const done=()=>{if(motions.get(el)===a)motions.delete(el)};
  a.finished.then(done,done);return a
 }
 function control(target){
  const el=target?.closest?.(buttons);
  if(!el||!el.closest(scope)||el.closest('[inert],canvas,iframe,video,audio')||el.matches(':disabled,[aria-disabled="true"],[aria-busy="true"]'))return null;
  return el;
 }
 function release(id,settle=true){
  const el=pressed.get(id);pressed.delete(id);if(!el)return;
  el.removeAttribute('data-ui-pressed');
  if(settle&&enabled()&&visible(el)&&!el.matches('label,summary,input'))animate(el,[{scale:'.965'},{scale:'1.014',offset:.55},{scale:'1'}],{duration:235});
 }
 function clear(){for(const id of [...pressed.keys()])release(id,false);for(const el of [...motions.keys()])stop(el)}
 function sync(){if(!enabled())clear()}
 document.addEventListener('pointerdown',e=>{
  if(!enabled()||e.button!==0||!e.isPrimary)return;
  const el=control(e.target);if(!el)return;
  stop(el);release(e.pointerId,false);pressed.set(e.pointerId,el);el.setAttribute('data-ui-pressed','');
 },{capture:true,passive:true});
 document.addEventListener('pointerup',e=>release(e.pointerId),{capture:true,passive:true});
 for(const type of ['pointercancel','lostpointercapture'])document.addEventListener(type,e=>release(e.pointerId,false),{capture:true,passive:true});
 document.addEventListener('click',e=>{
  if(!enabled()||e.detail!==0||!e.isTrusted)return;
  const el=control(e.target);if(el)animate(el,[{scale:'.97'},{scale:'1'}],{duration:190});
 },{capture:true,passive:true});
 function capture(){
  if(!enabled())return null;
  const nodes=[...document.querySelectorAll('#work-category,#work-tool,#studio-header .category-tab:not([hidden]),#studio-header .tool-tab:not([hidden])')].filter(visible).slice(0,12);
  return new Map(nodes.map(el=>[el,{rect:el.getBoundingClientRect(),text:el.textContent}]));
 }
 function enterPanel(panel,previous){
  if(!enabled())return;
  queueMicrotask(()=>{
   if(!enabled()||!visible(panel))return;
   const changes=[];
   for(const [el,old] of previous||[]){
    if(!visible(el))continue;
    const r=el.getBoundingClientRect(),dx=old.rect.left-r.left,dy=old.rect.top-r.top;
    if(Math.abs(dx)+Math.abs(dy)>1&&Math.abs(dx)<240&&Math.abs(dy)<60)changes.push({el,dx,dy});
    else if(old.text!==el.textContent){const label=el.querySelector('span');if(label)changes.push({el:label,dx:0,dy:0,label:true})}
   }
   if(window.VimoMotion)window.VimoMotion.wipe(panel);
   else animate(panel,[{opacity:.52,scale:'.988'},{opacity:1,scale:'1'}],{duration:270});
   for(const {el,dx,dy,label} of changes.slice(0,4))animate(el,label?[{opacity:.4,scale:'.93'},{opacity:1,scale:'1'}]:[{translate:dx+'px '+dy+'px'},{translate:'0 0'}],{duration:250});
  });
 }
 function reveal(el,delay=0){return animate(el,[{opacity:.25,scale:'.982'},{opacity:1,scale:'1'}],{duration:265,delay,fill:'backwards'})}
 const stateObserver=new MutationObserver(records=>{
  if(!enabled())return;
  const reveals=new Set(),states=new Set();
  for(const rec of records){
   const el=rec.target;if(!(el instanceof HTMLElement)||!visible(el))continue;
   if(rec.attributeName==='hidden'&&!el.hidden&&!el.matches('[role="tabpanel"],.tool-tab,.glass-traveller')&&!el.closest('canvas,video,audio,iframe'))reveals.add(el);
   else if(rec.attributeName==='aria-invalid'&&el.getAttribute('aria-invalid')==='true')states.add(el);
   else if(['aria-pressed','aria-selected','aria-expanded','aria-busy'].includes(rec.attributeName)&&el.getAttribute(rec.attributeName)!==rec.oldValue&&!el.matches('.category-tab,.tool-tab'))states.add(el);
  }
  let count=0;for(const el of reveals){if(count>=4)break;if([...reveals].some(other=>other!==el&&other.contains(el)))continue;reveal(el);count++}
  for(const el of [...states].slice(0,3)){
   if(el.hasAttribute('data-ui-pressed'))continue;
   const icon=el.querySelector(':scope > svg,:scope > span > svg');
   if(icon)animate(icon,[{scale:'.85',opacity:.65},{scale:'1',opacity:1}],{duration:220});
   else animate(el,[{opacity:.72},{opacity:1}],{duration:170})
  }
 });
 for(const el of document.querySelectorAll(scope))stateObserver.observe(el,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','aria-invalid','aria-pressed','aria-selected','aria-expanded','aria-busy']});
 const listObserver=new MutationObserver(records=>{
  if(!enabled())return;
  const items=new Set();
  for(const r of records)for(const node of r.addedNodes)if(node instanceof HTMLElement&&items.size<4&&visible(node))items.add(node);
  let i=0;for(const el of items)reveal(el,i++*20);
 });
 for(const el of document.querySelectorAll(lists))listObserver.observe(el,{childList:true});
 document.addEventListener('change',e=>{
  if(!enabled())return;
  const el=e.target;if(!el?.closest?.(scope))return;
  if(el.matches('input[type=checkbox],input[type=radio],select'))animate(el,[{scale:'.94'},{scale:'1'}],{duration:180});
 },{passive:true});
 document.addEventListener('spoti:motion',sync);document.addEventListener('visibilitychange',sync);
 reduce.addEventListener?.('change',sync);compact.addEventListener?.('change',clear);
 window.addEventListener('blur',()=>{for(const id of [...pressed.keys()])release(id,false)});
 window.addEventListener('pagehide',clear);
 window.VimoToolMotion=Object.freeze({enabled,stop,capture,enterPanel});
})();
