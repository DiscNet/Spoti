// A single fractional split drives both the crop and the handle on the same frame.
export function clampSplit(value){const n=Number(value);return Number.isFinite(n)?Math.min(100,Math.max(0,n)):50}
export function splitStep(current,target,elapsed){
 const dt=Math.max(1,Math.min(64,elapsed));
 const next=current+(target-current)*(1-Math.exp(-dt/34));
 return Math.abs(next-target)<.055?target:next;
}
export function createSplitMotion(stage,range,win,doc){
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let current=clampSplit(range.value),target=current,frame=0,last=0;
 const paint=()=>stage.style.setProperty('--split',current+'%');
 function reset(){
  if(frame)win.cancelAnimationFrame(frame);
  frame=0;last=0;current=target=clampSplit(range.value);paint();
 }
 function tick(now){
  frame=0;
  if(reduced.matches||doc.hidden){reset();return}
  const dt=last?now-last:16.7;last=now;
  current=splitStep(current,target,dt);paint();
  if(current!==target)frame=win.requestAnimationFrame(tick);
  else last=0;
 }
 function sync(){
  target=clampSplit(range.value);
  range.setAttribute('aria-valuetext',target+'% original, '+(100-target)+'% resultado');
  if(reduced.matches||doc.hidden||typeof win.requestAnimationFrame!=='function'){reset();return}
  if(target===current&&!frame)return;
  if(!frame){last=0;frame=win.requestAnimationFrame(tick)}
 }
 range.addEventListener('input',sync);
 reduced.addEventListener?.('change',()=>{if(reduced.matches)reset()});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset()});
 win.addEventListener('pagehide',reset);
 reset();sync();
 return {reset,sync};
}
const stage=typeof document==='undefined'?null:document.getElementById('showcase-stage'),range=typeof document==='undefined'?null:document.getElementById('showcase-range');
if(stage&&range){
 const get=id=>document.getElementById(id),before=get('showcase-original'),after=get('showcase-result'),loading=get('showcase-loading'),effect=get('showcase-effect');
 const motion=createSplitMotion(stage,range,window,document);
 const decoded=async url=>{const i=new Image();i.src=url;await i.decode();return i};
 async function init(){
  try{
   const a='/assets/showcase/compare-before.webp',b='/assets/showcase/compare-after.webp';
   await Promise.all([decoded(a),decoded(b)]);
   before.src=a;after.src=b;after.hidden=false;stage.dataset.ready='true';range.disabled=false;loading.hidden=true;
   effect.textContent='Glyph Matrix';range.value='50';motion.reset();motion.sync();
  }catch{loading.textContent='A demonstração está indisponível. Abra o ImageLab para explorar os efeitos.'}
 }
 if('IntersectionObserver' in window){const o=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){o.disconnect();init()}},{rootMargin:'180px'});o.observe(stage)}else init();
 // Show real browser captures only; never show text-only fallback cards.
 async function loadShots(){
  try{
   const m=await fetch('/assets/showcase/captures.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null);
   if(!m||m.kind!=='browser-capture'||!Array.isArray(m.screenshots))return;
   const heading=document.querySelector('.showcase-gallery-heading'),gallery=document.querySelector('.showcase-gallery');
   if(!heading||!gallery)return;
   for(const fig of gallery.querySelectorAll('[data-shot]')){
    const id=fig.dataset.shot;
    if(!m.screenshots.includes(id)||!['image-lab','glass-lab','video-cut','docs'].includes(id))continue;
    const img=fig.querySelector('img'),card=fig.closest('.showcase-tool');
    if(!img||!card)continue;
    const reveal=()=>{if(!img.naturalWidth)return;fig.hidden=false;card.hidden=false;heading.hidden=false;gallery.hidden=false};
    img.fetchPriority='low';img.loading='eager';img.addEventListener('load',reveal,{once:true});img.src='/assets/showcase/'+id+'.jpg?v='+encodeURIComponent(m.capturedAt||'1');
    if(img.complete)reveal();
   }
  }catch{}
 }
 loadShots();
}
