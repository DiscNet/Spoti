const stage=document.getElementById('showcase-stage'),range=document.getElementById('showcase-range');
if(stage&&range){
 const get=id=>document.getElementById(id),before=get('showcase-original'),after=get('showcase-result'),loading=get('showcase-loading'),source=get('showcase-source'),effect=get('showcase-effect');
 const sync=()=>{const v=Math.min(100,Math.max(0,Number(range.value)));stage.style.setProperty('--split',v+'%');get('showcase-percent').value=v+'% original';range.setAttribute('aria-valuetext',v+'% original, '+(100-v)+'% resultado')};
 range.addEventListener('input',sync);sync();
 const decoded=async url=>{const i=new Image();i.src=url;await i.decode();return i};
 async function init(){
  try{
   const a='/assets/showcase/compare-before.webp',b='/assets/showcase/compare-after.webp';
   await Promise.all([decoded(a),decoded(b)]);
   before.src=a;after.src=b;after.hidden=false;stage.dataset.ready='true';range.disabled=false;loading.hidden=true;
   source.textContent='Comparação fornecida para o ImageLab · enquadramento horizontal de 1536 × 864 px';effect.textContent='Glyph Matrix';range.value='50';sync();
  }catch{loading.textContent='A demonstração está indisponível. Abra o ImageLab para explorar os efeitos.'}
 }
 if('IntersectionObserver' in window){const o=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){o.disconnect();init()}},{rootMargin:'180px'});o.observe(stage)}else init();
 // Show real browser captures only; never show text-only fallback cards.
 async function loadShots(){
  try{
   const m=await fetch('/assets/showcase/captures.json',{cache:'force-cache'}).then(r=>r.ok?r.json():null);
   if(!m||m.kind!=='browser-capture'||!Array.isArray(m.screenshots))return;
   const heading=document.querySelector('.showcase-gallery-heading'),gallery=document.querySelector('.showcase-gallery');
   if(!heading||!gallery)return;
   for(const fig of gallery.querySelectorAll('[data-shot]')){
    const id=fig.dataset.shot;
    if(!m.screenshots.includes(id)||!['image-lab','glass-lab','video-cut','docs'].includes(id))continue;
    const img=fig.querySelector('img'),card=fig.closest('.showcase-tool');
    if(!img||!card)continue;
    const reveal=()=>{if(!img.naturalWidth)return;fig.hidden=false;card.hidden=false;heading.hidden=false;gallery.hidden=false};
    img.loading='eager';img.addEventListener('load',reveal,{once:true});img.src='/assets/showcase/'+id+'.jpg';
    if(img.complete)reveal();
   }
  }catch{}
 }
 loadShots();
}
