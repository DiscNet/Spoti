(() => {
 'use strict';
 document.addEventListener('DOMContentLoaded',()=>{
   const art=document.querySelector('#panel-spotify .art');
   if(art&&'IntersectionObserver' in window){
     const observer=new IntersectionObserver(([entry])=>{art.dataset.studioVisible=String(entry.isIntersecting)},{threshold:.08});
     observer.observe(art);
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
