(() => {
 'use strict';
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 function localTiles(x,y,size){
 const radius=size*2.65,tiles=[];
 for(let row=Math.floor((y-radius)/size);row<=Math.floor((y+radius)/size);row++)for(let col=Math.floor((x-radius)/size);col<=Math.floor((x+radius)/size);col++){
   const cx=(col+.5)*size,cy=(row+.5)*size,d=Math.hypot(cx-x,cy-y)/radius;
   if(d>=1)continue;
   const t=1-d,weight=t*t*(3-2*t),ring=Math.exp(-((d-.55)**2)/.045);
   tiles.push({cx,cy,weight,depth:-7.5*weight+3.5*ring*(1-d)});
 }
 return tiles;
}
 document.addEventListener('DOMContentLoaded',()=>{
   const site=document.getElementById('site-content'),pane=site?.querySelector('.studio-relief'),canvas=pane?.querySelector('canvas');
   if(!site||!pane||!canvas)return;
   const ctx=canvas.getContext('2d');if(!ctx)return;
   const reduced=matchMedia('(prefers-reduced-motion: reduce)'),contrast=matchMedia('(prefers-contrast: more)'),forced=matchMedia('(forced-colors: active)');
   let point=null,pointerId=null,pressed=false,releaseAt=0,raf=0,last=0,amount=0,cell=0,extent=0,scale=1;
   function enabled(){return !document.hidden&&!reduced.matches&&!contrast.matches&&!forced.matches&&document.documentElement.dataset.motion==='playing'}
   function clear(){
     if(raf)cancelAnimationFrame(raf);raf=0;point=null;pointerId=null;pressed=false;releaseAt=0;last=0;amount=0;
     delete pane.dataset.active;ctx.clearRect(0,0,extent,extent);
   }
   function rounded(x,y,s,r){
     ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+s-r,y);ctx.quadraticCurveTo(x+s,y,x+s,y+r);
     ctx.lineTo(x+s,y+s-r);ctx.quadraticCurveTo(x+s,y+s,x+s-r,y+s);
     ctx.lineTo(x+r,y+s);ctx.quadraticCurveTo(x,y+s,x,y+s-r);
     ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
   }
   function ensureSize(){
     const next=site.clientWidth<720?23:30,dpr=Math.min(window.devicePixelRatio||1,1.75);
     if(cell===next&&scale===dpr)return;
     cell=next;scale=dpr;extent=cell*8;
     canvas.width=Math.round(extent*scale);canvas.height=Math.round(extent*scale);
     canvas.style.width=extent+'px';canvas.style.height=extent+'px';
     ctx.setTransform(canvas.width/extent,0,0,canvas.height/extent,0,0);
   }
   function paint(){
     ensureSize();
     const left=Math.floor(point.x/cell)*cell-cell*3,top=Math.floor(point.y/cell)*cell-cell*3;
     canvas.style.transform='translate('+left+'px,'+top+'px)';
     ctx.clearRect(0,0,extent,extent);
     for(const tile of localTiles(point.x,point.y,cell)){
       const w=tile.weight*amount,depth=tile.depth*amount;
       if(w<.006)continue;
       const s=cell-1.15,x=tile.cx-left-s/2,y=tile.cy-top-s/2-depth*.32;
       const raised=clamp(depth/3),pressedDepth=clamp(-depth/7.5);
       ctx.globalAlpha=clamp(w*1.32);
       if(depth>0){ctx.fillStyle='#34243f';ctx.fillRect(x+1,y+s-1,s-2,Math.min(3.5,depth*.8));}
       rounded(x,y,s,Math.max(1.2,cell*.075));
       const face=ctx.createLinearGradient(x,y,x+s,y+s);
       face.addColorStop(0,'rgba(190,153,235,'+(.19+raised*.22)+')');
       face.addColorStop(.48,'rgba(126,90,167,.18)');
       face.addColorStop(1,'rgba(38,25,53,'+(.24+pressedDepth*.25)+')');
       ctx.fillStyle=face;ctx.fill();
       ctx.save();ctx.clip();
       const glow=ctx.createRadialGradient(x+s*.47,y+s*.43,0,x+s*.5,y+s*.5,s*.72);
       glow.addColorStop(0,'rgba(213,182,255,.24)');glow.addColorStop(.55,'rgba(158,119,207,.12)');glow.addColorStop(1,'rgba(19,14,29,.15)');
       ctx.fillStyle=glow;ctx.fillRect(x,y,s,s);ctx.restore();
       ctx.strokeStyle='rgba(218,190,255,.26)';ctx.lineWidth=.65;ctx.stroke();
       ctx.beginPath();ctx.moveTo(x+2,y+.7);ctx.lineTo(x+s-2,y+.7);
       ctx.strokeStyle='rgba(239,220,255,.34)';ctx.stroke();
     }
     ctx.globalAlpha=1;pane.dataset.active='true';
   }
   function schedule(){if(!raf)raf=requestAnimationFrame(frame)}
   function frame(now){
     raf=0;if(!enabled()||!point){clear();return}
     const dt=last?Math.min(48,now-last):16;last=now;
     const target=pressed||now<releaseAt?1:0;
     amount+=(target-amount)*(1-Math.exp(-dt/(target?65:115)));
     if(!target&&amount<.009){clear();return}
     if(target&&amount>.995)amount=1;
     paint();
     if(Math.abs(target-amount)>.005||(!pressed&&now<releaseAt)||!target)schedule();else last=0;
   }
   function locate(e){
     const rect=pane.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
     if(x<0||y<0||x>rect.width||y>rect.height)return false;
     point={x,y};return true;
   }
   site.addEventListener('pointerdown',e=>{
     if(!enabled()||!e.isPrimary||e.button!==0||!locate(e))return;
     pointerId=e.pointerId;pressed=true;releaseAt=0;schedule();
   },{passive:true,capture:true});
   window.addEventListener('pointermove',e=>{
     if(!pressed||e.pointerId!==pointerId)return;
     if(e.pointerType==='mouse'&&!(e.buttons&1)){clear();return}
     if(locate(e))schedule();else clear();
   },{passive:true});
   window.addEventListener('pointerup',e=>{
     if(!pressed||e.pointerId!==pointerId)return;
     if(!locate(e)){clear();return}
     pressed=false;pointerId=null;releaseAt=performance.now()+90;schedule();
   },{passive:true});
   window.addEventListener('pointercancel',e=>{if(e.pointerId===pointerId)clear()},{passive:true});
   for(const event of ['blur','scroll','resize','pagehide'])window.addEventListener(event,clear,{passive:true});
   for(const event of ['visibilitychange','spoti:motion','spoti:tool'])document.addEventListener(event,clear);
   for(const query of [reduced,contrast,forced])query.addEventListener?.('change',clear);
 },{once:true});
})();
