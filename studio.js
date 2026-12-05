(() => {
 'use strict';
 document.addEventListener('DOMContentLoaded',()=>{
   const art=document.querySelector('#panel-spotify .art');
   if(art&&'IntersectionObserver' in window){
     const observer=new IntersectionObserver(([entry])=>{art.dataset.studioVisible=String(entry.isIntersecting)},{threshold:.08});
     observer.observe(art);
   }
   const light=document.querySelector('.studio-fluted-light');
   const filter=document.getElementById('spoti-fluted-refraction');
   const map=document.getElementById('spoti-fluted-map');
   const tile=document.getElementById('spoti-fluted-tile');
   const displacement=document.getElementById('spoti-fluted-displace');
   // Filter the dedicated gradient directly, independent of backdrop-filter.
   if(light&&filter&&map&&tile&&displacement&&'ResizeObserver' in window&&CSS.supports('filter','url(#spoti-fluted-refraction)')){
     function sizeOptics(){
       const w=light.clientWidth,h=light.clientHeight;
       if(w<10||h<10){delete light.dataset.refraction;return;}
       const pitch=w<760?216:300;
       for(const node of [filter,tile]){node.setAttribute('width',w);node.setAttribute('height',h);}
       map.setAttribute('width',pitch);map.setAttribute('height',h);
       displacement.setAttribute('scale',w<760?24:38);
       light.dataset.refraction='ready';
     }
     const opticalObserver=new ResizeObserver(sizeOptics);
     opticalObserver.observe(light);
     sizeOptics();
   }
   const allowed=new Set(['instagram','local-audio','image-lab']);
   for(const button of document.querySelectorAll('[data-studio-open]')){
     button.addEventListener('click',()=>{
       const tool=button.dataset.studioOpen;
       if(!allowed.has(tool)||!window.SpotiNavigation?.open(tool))return;
       document.querySelector('[role="tab"][aria-selected="true"]')?.focus();
       window.scrollTo({top:0,behavior:'instant'});
     });
   }
 },{once:true});
})();
