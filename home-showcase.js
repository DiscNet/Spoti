const stage=document.getElementById('showcase-stage'),range=document.getElementById('showcase-range');
if(stage&&range){
 const get=id=>document.getElementById(id),before=get('showcase-original'),after=get('showcase-result'),loading=get('showcase-loading'),source=get('showcase-source'),effect=get('showcase-effect'),status=get('showcase-file-status');
 const sync=()=>{const v=Math.min(100,Math.max(0,Number(range.value)));stage.style.setProperty('--split',v+'%');get('showcase-percent').value=v+'% original';range.setAttribute('aria-valuetext',v+'% original, '+(100-v)+'% resultado')};
 range.addEventListener('input',sync);sync();
 let baseline=null,activeURLs=[],revision=0;
 const decoded=async url=>{const i=new Image();i.src=url;await i.decode();return i};
 function install(pair){before.src=pair.before;after.src=pair.after;after.hidden=false;stage.dataset.ready='true';range.disabled=false;loading.hidden=true;source.textContent=pair.source;effect.textContent=pair.effect;range.value='50';sync()}
 const revoke=()=>{for(const url of activeURLs)URL.revokeObjectURL(url);activeURLs=[]};
 // The original and processed images supplied for this showcase are real
 // pre-rendered WebP files. No image processing or animation loop on visitors.
 async function init(){
  const ticket=++revision;
  try{
   const a='/assets/showcase/compare-before.webp',b='/assets/showcase/compare-after.webp';
   await Promise.all([decoded(a),decoded(b)]);
   baseline={before:a,after:b,source:'Comparação fornecida para o ImageLab · enquadramento horizontal de 1536 × 864 px',effect:'Glyph Matrix'};
   if(ticket===revision)install(baseline);
  }catch{if(ticket===revision){loading.textContent='A demonstração está indisponível. Selecione dois arquivos ou abra o ImageLab.'}}
 }
 if('IntersectionObserver' in window){const o=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){o.disconnect();init()}},{rootMargin:'180px'});o.observe(stage)}else init();
 const inputs=[get('showcase-file-before'),get('showcase-file-after')];
 async function choose(){
  if(inputs.some(i=>!i.files[0]))return;
  if(inputs.some(i=>!['image/jpeg','image/png','image/webp'].includes(i.files[0].type)||i.files[0].size>20*1024*1024)){status.textContent='Selecione PNG, JPG ou WebP de até 20 MB.';return}
  const ticket=++revision,urls=inputs.map(i=>URL.createObjectURL(i.files[0]));
  try{
   const images=await Promise.all(urls.map(decoded));
   if(ticket!==revision){urls.forEach(u=>URL.revokeObjectURL(u));return}
   const ratio=i=>i.naturalWidth/i.naturalHeight;
   if(Math.abs(ratio(images[0])/ratio(images[1])-1)>.03)throw Error('As imagens precisam ter a mesma proporção.');
   revoke();activeURLs=urls;install({before:urls[0],after:urls[1],source:'Arquivos locais selecionados',effect:'Comparação personalizada'});status.textContent='Imagens abertas. Arraste a divisória.';
  }catch(e){urls.forEach(u=>URL.revokeObjectURL(u));if(ticket===revision)status.textContent=e.message||'Não foi possível abrir as imagens.'}
 }
 for(const i of inputs)i.addEventListener('change',choose);
 get('showcase-reset').addEventListener('click',()=>{revision++;revoke();for(const i of inputs)i.value='';status.textContent='';if(baseline)install(baseline);else init()});
 window.addEventListener('pagehide',e=>{if(!e.persisted){revoke();}});
 // Only publish authentic browser captures from the fixed manifest. Never
 // replace a missing capture with generated artwork or a mockup.
 async function loadShots(){
  try{
   const m=await fetch('/assets/showcase/captures.json',{cache:'force-cache'}).then(r=>r.ok?r.json():null);
   if(!m||m.kind!=='browser-capture'||!Array.isArray(m.screenshots))return;
   for(const fig of document.querySelectorAll('[data-shot]')){
    const id=fig.dataset.shot;
    if(!m.screenshots.includes(id)||!['image-lab','glass-lab','video-cut','docs'].includes(id))continue;
    const img=fig.querySelector('img');img.loading='eager';img.addEventListener('load',()=>fig.hidden=false,{once:true});img.src='/assets/showcase/'+id+'.jpg';
   }
  }catch{}
 }
 loadShots();
}
