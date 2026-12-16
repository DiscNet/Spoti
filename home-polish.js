// Pointer light for the download cards. Fine pointers only; nothing runs on touch devices.
export function mountHomePolish(win,doc){
 if(!doc.body?.matches('body.vimo-home#inicio')||!win.matchMedia('(hover:hover) and (pointer:fine)').matches)return;
 for(const card of doc.querySelectorAll('.download-platform')){
  card.addEventListener('pointermove',event=>{
   const box=card.getBoundingClientRect();
   card.style.setProperty('--mx',(event.clientX-box.left)+'px');
   card.style.setProperty('--my',(event.clientY-box.top)+'px');
  },{passive:true});
 }
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountHomePolish(window,document);
