/* VimoBr interaction motion — presentation only; never invokes actions or requests. */
(()=>{
 'use strict';
 if(!document.body.classList.contains('vimo-workspace'))return;
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const scope='#work-main,#studio-header,#work-picker,#work-finder,#vimo-side-menu,#ai-panel,#music-dock';
 const controlSelector='button,a[href],[role="button"],input[type="button"],input[type="submit"],summary,label[for]';
 const results='#result,#spotify-album-result,#insta-result,#insta-audio-result,#local-audio-result,#shazam-result,#nick-result,#youtube-result,#tiktok-result,#cut-result,#vl-result,#spotify-search-results,#youtube-search-results,#ai-history';
 const lists='#work-options,#work-matches,#spotify-search-results,#youtube-search-results,#lab-search-results,#ai-messages,#ai-history-list';
 const animations=new Map(),pressed=new Map(),effects=new Set();
 const enabled=()=>root.dataset.motion==='playing'&&!document.hidden&&!reduce.matches;
 const visible=el=>el?.isConnected&&!el.closest('[hidden]')&&el.getClientRects().length>0;
 const ease='cubic-bezier(.2,.75,.22,1)';
 function stop(el){const a=animations.get(el);if(a){animations.delete(el);a.cancel()}}
 function animate(el,frames,options={}){
  if(!enabled()||!visible(el)||typeof el.animate!=='function')return null;
  stop(el);
  if(animations.size>=24){const first=animations.keys().next().value;stop(first)}
  let a;
  try{a=el.animate(frames,{duration:330,easing:ease,...options})}catch{return null}
  animations.set(el,a);
  const cleanup=()=>{if(animations.get(el)===a)animations.delete(el)};
  a.finished.then(cleanup,cleanup);return a;
 }
 function release(id){
  const el=pressed.get(id);pressed.delete(id);
  if(el&&![...pressed.values()].includes(el))el.removeAttribute('data-ui-pressed');
 }
 function control(target){
  const el=target?.closest?.(controlSelector);
  if(!el||!el.closest(scope)||el.closest('[inert]')||el.matches(':disabled,[aria-disabled="true"],[aria-busy="true"]'))return null;
  // Do not interfere with editor drags, range controls, or game/media surfaces.
  if(el.closest('canvas,iframe,video,audio')||el.matches('label[for]')&&!el.querySelector('svg')&&!el.classList.contains('local-file-label')&&!el.matches('.lab-drop,.upscale-file-drop'))return null;
  return el;
 }
 function clear(){
  for(const id of [...pressed.keys()])release(id);
  for(const el of [...animations.keys()])stop(el);
  for(const fx of effects){fx.animation?.cancel();fx.node.remove()}
  effects.clear();
 }
 function sync(){if(!enabled())clear()}
 document.addEventListener('pointerdown',e=>{
  if(!enabled()||e.button!==0||!e.isPrimary)return;
  const el=control(e.target);if(!el)return;
  release(e.pointerId);pressed.set(e.pointerId,el);el.setAttribute('data-ui-pressed','');
 },{capture:true,passive:true});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>release(e.pointerId),{capture:true,passive:true});
 // A clipped optical highlight at the actual tap coordinates. A top-level
 // dialog must keep its effect inside the top layer; ordinary effects use a
 // fixed overlay in the body. No layout change to the button itself.
 function flare(el,e){
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height||r.width>innerWidth*1.1||r.height>240)return;
  while(effects.size>=5){const oldest=effects.values().next().value;oldest.animation?.cancel();oldest.node.remove();effects.delete(oldest)}
  const layer=document.createElement('span'),light=document.createElement('span');
  layer.className='vimo-tap-light';light.className='vimo-tap-core';layer.setAttribute('aria-hidden','true');
  const radius=getComputedStyle(el).borderRadius;
  const x=e.detail===0?r.width/2:Math.max(0,Math.min(r.width,e.clientX-r.left));
  const y=e.detail===0?r.height/2:Math.max(0,Math.min(r.height,e.clientY-r.top));
  const size=Math.min(360,Math.max(65,Math.hypot(r.width,r.height)*1.8));
  Object.assign(layer.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:radius});
  Object.assign(light.style,{left:x+'px',top:y+'px',width:size+'px',height:size+'px'});
  layer.append(light);
  const top=el.closest('dialog[open],#ai-panel:popover-open');
  (top||document.body).append(layer);
  // Some dialog styles establish a fixed containing block. Avoid a misplaced
  // decoration when the browser has not positioned the overlay at the target.
  const placed=layer.getBoundingClientRect();
  if(Math.abs(placed.left-r.left)>3||Math.abs(placed.top-r.top)>3){layer.remove();return}
  if(typeof light.animate!=='function'){layer.remove();return}
  let a;try{a=light.animate([{transform:'translate(-50%,-50%) scale(.14)',opacity:.8},{transform:'translate(-50%,-50%) scale(1)',opacity:.35,offset:.6},{transform:'translate(-50%,-50%) scale(1.15)',opacity:0}],{duration:430,easing:ease})}catch{layer.remove();return}
  const fx={node:layer,animation:a};effects.add(fx);
  const done=()=>{layer.remove();effects.delete(fx)};a.finished.then(done,done);
 }
 document.addEventListener('click',e=>{
  if(!enabled())return;const el=control(e.target);if(!el)return;
  flare(el,e);
  // Separate icon motion from the existing travelling glass indicator.
  const icon=el.querySelector(':scope > svg:not(.glass-traveller svg),:scope > span > svg');
  if(icon&&!el.matches('.category-tab,.tool-tab')&&!el.closest('.lab-stage,.vl-stage'))animate(icon,[{scale:'.91'},{scale:'1.09',offset:.56},{scale:'1'}],{duration:260});
 },{capture:true,passive:true});
 function reveal(el,delay=0){
  return animate(el,[{opacity:.45,translate:'0 9px'},{opacity:1,translate:'0 0'}],{duration:340,delay,fill:'backwards'});
 }
 // Only real result reveals and newly inserted list items; never animate every
 // streaming text mutation, every editor pixel, or every status update.
 const observer=new MutationObserver(records=>{
  if(!enabled())return;
  const nodes=new Set(),groups=new Map();
  for(const record of records){
   const el=record.target;if(!(el instanceof Element))continue;
   if(record.type==='attributes'){
    if(record.attributeName==='hidden'&&el.matches(results)&&!el.hidden)nodes.add(el);
    if(record.attributeName==='aria-invalid'&&el.getAttribute('aria-invalid')==='true'&&el.matches('input,textarea,select'))animate(el,[{translate:'0 0'},{translate:'-4px 0',offset:.24},{translate:'3px 0',offset:.56},{translate:'0 0'}],{duration:230});
   }else if(el.matches(lists)){
    let group=groups.get(el);if(!group){group=new Set();groups.set(el,group)}
    for(const child of record.addedNodes)if(child instanceof HTMLElement&&group.size<7)group.add(child);
   }
  }
  for(const el of nodes)reveal(el);
  for(const group of groups.values()){let i=0;for(const el of group)reveal(el,i++*27)}
 });
 for(const el of document.querySelectorAll(scope))observer.observe(el,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','aria-invalid']});
 document.addEventListener('spoti:motion',sync);
 document.addEventListener('visibilitychange',sync);
 reduce.addEventListener?.('change',sync);
 window.addEventListener('blur',()=>{for(const id of [...pressed.keys()])release(id)});
 window.addEventListener('pagehide',clear);
 // Navigation owns state. Presentation can be cancelled without leaving any
 // inline transforms, hidden states or focus changes behind.
 window.VimoToolMotion=Object.freeze({enabled,stop,
  enterPanel(el){return animate(el,[{opacity:.25,translate:'0 13px'},{opacity:1,translate:'0 0'}],{duration:340})},
  exitPanel(el){return animate(el,[{opacity:1,translate:'0 0'},{opacity:.18,translate:'0 -5px'}],{duration:105,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'})}
 });
})();
