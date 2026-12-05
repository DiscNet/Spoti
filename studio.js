(() => {
 'use strict';
 document.addEventListener('DOMContentLoaded',()=>{
   const art=document.querySelector('#panel-spotify .art');
   if(art&&'IntersectionObserver' in window){
     const observer=new IntersectionObserver(([entry])=>{art.dataset.studioVisible=String(entry.isIntersecting)},{threshold:.08});
     observer.observe(art);
   }
   const pane=art?.querySelector('.studio-fluted');
   const filter=document.getElementById('spoti-fluted-refraction'),map=document.getElementById('spoti-fluted-map'),displacement=document.getElementById('spoti-fluted-displace');
   // Chromium supports SVG backdrop displacement; retain a readable CSS material elsewhere.
   if(pane&&filter&&map&&displacement&&'ResizeObserver' in window&&/Chrome\/|Chromium\/|Edg\/|OPR\//.test(navigator.userAgent)&&!/CriOS\/|EdgiOS\//.test(navigator.userAgent)&&CSS.supports('backdrop-filter','url(#spoti-fluted-refraction)')){
     function sizeOptics(){
       const w=pane.clientWidth,h=pane.clientHeight;
       if(w<10||h<10){delete pane.dataset.refraction;return;}
       for(const node of [filter,map]){node.setAttribute('width',w);node.setAttribute('height',h);}
       displacement.setAttribute('scale',Math.max(7,Math.min(24,w/12*1.6)));
       pane.dataset.refraction='ready';
     }
     const opticalObserver=new ResizeObserver(sizeOptics);
     opticalObserver.observe(pane);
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
