// Sticky workspace header: hide while reading down, return on the way up.
// It never hides while one of its menus is open or while focus is inside it.
(()=>{
 const header=document.getElementById('studio-header');
 if(!header||document.body.classList.contains('diagnostics-route'))return;
 const root=document.documentElement;
 let last=window.scrollY,queued=false;
 const show=()=>{delete root.dataset.headerHidden};
 function update(){
  queued=false;
  const y=window.scrollY,delta=y-last;
  if(Math.abs(delta)<8)return;
  last=y;
  const busy=header.querySelector('[aria-expanded="true"]')||header.querySelector(':focus-visible');
  if(delta<0||y<header.offsetHeight||busy)show();else root.dataset.headerHidden='';
 }
 window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(update)}},{passive:true});
 header.addEventListener('focusin',show);
 window.addEventListener('pageshow',show);
})();
