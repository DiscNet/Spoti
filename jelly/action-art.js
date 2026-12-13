import {CLIPS,CELLS} from './clips.js';
import {connectedCoils} from './actions.js';
let atlas;
const cache=new Map(),TAU=Math.PI*2;
export function loadCastArt(){
 atlas=new Image();atlas.src=new URL('./casts.webp',import.meta.url).href;return atlas
}
export function frameAt(name,t,loop=true){
 const seq=CLIPS[name];if(!seq)return null;
 const total=seq.reduce((n,f)=>n+f[1],0);
 let tick=Math.max(0,Math.floor(60*t+1e-6));if(loop)tick%=total;
 for(const [id,d] of seq){if(tick<d)return id;tick-=d}
 return seq[seq.length-1][0]
}
// Tint only the selected animation cell. Avoid retaining an entire texture
// page for every player color on phones.
function cell(id,color){
 const data=CELLS[id];if(!data||!atlas?.naturalWidth)return;
 const [x,y,w,h]=data,key=id+':'+color;
 if(cache.has(key))return cache.get(key);
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d');ctx.drawImage(atlas,x,y,w,h,0,0,w,h);
 if(/^#[a-f0-9]{6}$/i.test(color)){
  const n=parseInt(color.slice(1),16),channels=[n>>16,n>>8&255,n&255];
  const img=ctx.getImageData(0,0,w,h),p=img.data;
  for(let k=0;k<p.length;k+=4){
   if(!p[k+3])continue;
   const excess=p[k+1]-Math.max(p[k],p[k+2]);if(excess<=0)continue;
   const weight=Math.min(1,1.5*excess/Math.max(1,p[k+1])),shade=p[k+1]/255;
   for(let m=0;m<3;m++)p[k+m]=p[k+m]*(1-weight)+channels[m]*shade*weight
  }
  ctx.putImageData(img,0,0)
 }
 if(cache.size>=240)cache.delete(cache.keys().next().value);
 cache.set(key,c);return c
}
function draw(g,id,x,y,size,color,angle=0,align='center',flip=false){
 const img=cell(id,color);if(!img)return false;
 const [,,,,dx,dy,w,h]=CELLS[id],s=size/Math.max(w,h);
 g.save();g.translate(x,y);g.rotate(angle);if(flip)g.scale(-1,1);
 const px=align==='pivot'?dx:-w/2,py=align==='pivot'?dy:align==='base'?-h:-h/2;
 g.drawImage(img,px*s,py*s,w*s,h*s);g.restore();return true
}
const clip=(g,key,t,x,y,size,c,angle,base,flip)=>draw(g,frameAt(key,t),x,y,size,c,angle,base,flip);
const line=(g,p,q,width,c)=>{
 g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.lineWidth=width;g.strokeStyle=c;g.stroke()
};
function ring(g,p,r,c,width){
 g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.arc(p.x,p.y,Math.max(.01,r),0,TAU);g.stroke()
}
function light(g,p,r,c){
 if(!Number.isFinite(r)||r<=0)return;
 const v=g.createRadialGradient(p.x,p.y,0,p.x,p.y,r);v.addColorStop(0,c);v.addColorStop(1,c+'00');
 g.fillStyle=v;g.fillRect(p.x-r,p.y-r,2*r,2*r)
}
function beam(g,p,q,w,color){
 line(g,p,q,w*1.55,color+'5c');line(g,p,q,w,color);line(g,p,q,Math.max(.9,w*.47),'#fffdf8');
}
function sparks(g,p,q,u,t){
 let last=p;
 for(let i=1;i<=23;i++){
  const a=i/23,v=i===23?0:Math.sin(i*173+Math.floor(t*20)*31)*u*.43;
  const next={x:p.x+(q.x-p.x)*a+v,y:p.y+(q.y-p.y)*a+v*.8};
  beam(g,last,next,.28*u,'#64dbff');last=next
 }
}
function boulder(biome){return [628,655,642][biome]||628}
export function specialSprite(g,b,v,map){
 const a=b.action,u=b.r/.76,c=b.color;
 if(b.blink>0||b.hiddenTime>0)return true;
 if(!atlas?.naturalWidth)return false;
 if(!a){
  if(b.turnTime>0&&b.grounded){
   g.save();g.translate(v.x,v.y);g.rotate(Math.atan2(b.nx,-b.ny));
   const result=clip(g,'hero.runTurnAround',.2-b.turnTime,0,b.r,3.4*u,c,0,'base',b.facing<0);
   g.restore();return result
  }
  return false
 }
 const {id,phase,t,age,angle}=a,exit=phase==='exit',side=Math.cos(angle)<0;
 const tilt=b.grounded?Math.atan2(b.nx,-b.ny):0;
 const body=(name,clock,size,flip=b.facing<0)=>{
  g.save();g.translate(v.x,v.y);g.rotate(tilt);
  const r=clip(g,name,clock,0,b.grounded?b.r:0,size*u,c,0,b.grounded?'base':'center',flip);
  g.restore();return r
 };
 if(id===2)return draw(g,660,v.x,v.y,2*b.r,c,angle);
 if(id===30)return clip(g,age<.3?'drill.enter':a.end?'drill.exit':'drill.loop',t,v.x,v.y,4.4*u,c,angle-Math.PI/2);
 if(id===5){
  if(phase==='roll'){
   clip(g,'roll.wave',t,v.x,v.y,5*u,null,tilt,'center',a.dir<0);
   return clip(g,'roll.rollFast',t,v.x,v.y,2.6*u,c,tilt+t*16)
  }
  return body(age<.13?'roll.startup':'roll.loop',age,2.65)
 }
 if(id===23)return clip(g,phase==='drop'?'meteor.release':age<.6?'meteor.air':'meteor.hold',t,v.x,v.y,4.2*u,c,0);
 if(id===8){
  light(g,v,u*(3+age*.7),'#9a7bff');
  ring(g,v,u*(2+age*.8),'#ffffff99',Math.max(1,u*.12));
  g.strokeStyle='#372057';g.lineWidth=.35*u;g.beginPath();g.arc(v.x,v.y,2.5*u,-Math.PI/2,age/9*TAU-Math.PI/2);g.stroke();
  return body(age<.333?'time.idleToFall':age<1?'time.fallToLoop':'time.loop',age,3.7)
 }
 if(id===11||id===13)return body(t<.09?'gust.castAir':'gust.exit',t,2.95);
 if(id===1||id===7)return body(exit?'place.recover':'place.cast',t,2.8);
 if(id===6){
  if(!exit)draw(g,boulder(map.biome),v.x,v.y-u*5.9,4.2*u);
  return body(exit?'lift.exit':age<.35?'lift.enter':'lift.idle',t,6.8,side)
 }
 if([10,27,36].includes(id)){
  const name=({10:'gun',27:'shrink',36:'copy'})[id]+'.gunTransform'+(exit?'Fire':age>=(id===10?40:id===27?35:45)/60?'Loop':'');
  return draw(g,frameAt(name,t,false),v.x,v.y,u*(exit?5.4:4.9),c,side?angle-Math.PI:angle,'pivot',side)
 }
 if(id===4||id===19||id===12){
  const name=(id===12?'mine.':'toss.')+(a.ground?'g':'a')+(exit?'Exit':age<(id===12?.083:.25)?'Enter':'Loop');
  if(!exit){
   const n={x:v.x+Math.cos(angle)*u*3,y:v.y+Math.sin(angle)*u*3};
   draw(g,id===12?611:657,n.x,n.y,1.6*u,id===12?c:id===19?'#8797be':null,angle);
   if(id!==12)for(let i=1;i<=7;i++){
    const d=(3.7+i*(.52+.4*Math.min(1,t*1.5)))*u;
    ring(g,{x:v.x+Math.cos(angle)*d,y:v.y+Math.sin(angle)*d},u*.08,'white',Math.max(1,u*.14))
   }
  }
  return body(name,t,3.25,side)
 }
 if(id===34){
  const key=exit?'exit':phase==='beam'?'loop':'enter';
  if(a.ground){
   body('beam.'+key,t,3.2,side);
   clip(g,'beam.hand_'+key,t,v.x+2.3*u*Math.cos(angle),v.y+2.3*u*Math.sin(angle),4.6*u,c,angle+Math.PI)
  }else clip(g,'beam.'+key+'Air',t,v.x,v.y,3.7*u,c,angle-Math.PI/2);
  const orb={x:v.x+Math.cos(angle)*3.6*u,y:v.y+Math.sin(angle)*3.6*u};
  if(phase==='beam'){
   const end=a.join||{x:a.ex,y:a.ey};
   beam(g,orb,end,u*2.2,'#ff8135');
   if(a.join)beam(g,a.join,{x:a.join.ex,y:a.join.ey},u*4.5,'#64ceff')
  }
  light(g,orb,(.6+Math.min(1,age)*2.6)*u,'#ff8742');
  clip(g,'orb.orange',age,orb.x,orb.y,(.8+Math.min(1,age)*2)*u);
  return true
 }
 return false
}
export function drawActions(g,w,over=false){
 const {state:s,players,map}=w,u=map.scale;
 g.save();g.lineCap='round';
 if(!over){
  for(const b of players)if(b.hook&&!b.eliminated){
   line(g,b,b.hook,u*.28,'#162c41');line(g,b,b.hook,u*.135,b.color);
   draw(g,600,b.hook.x,b.hook.y,1.25*u,b.color,b.hook.angle)
  }
  for(const [a,b,t] of connectedCoils(s.items))sparks(g,a,b,u,t);
 }
 for(const o of s.items){
  if(o.gone||o.blink||o.sleeping||o.held!=null||over!==(o.type==='cloud'))continue;
  const {type,x,y,r,color,angle,age}=o;
  switch(type){
   case 'engine':
   case 'coil':{
    const coil=type==='coil',h=coil?3.35:3;
    const end={x:x+Math.cos(angle)*r*h,y:y+Math.sin(angle)*r*h};
    if(!coil)clip(g,age<.17?'flame.start':age>5.18?'flame.end':'flame.loop',age,end.x,end.y,4*r,null,angle+Math.PI/2,'base');
    draw(g,coil?649:646,x,y,h*r,null,angle+Math.PI/2,'base');
    if(coil&&o.tip)light(g,o.tip,r,'#92f6ff');
    break
   }
   case 'mine':
    draw(g,611,x,y,2.35*r,color);
    ring(g,o,r*.36,o.age<2?'#fff09d':Math.sin(age*15)>0?'#f85037':'#ffc639',Math.max(1,r*.25));break;
   case 'boulder':draw(g,boulder(o.material),x,y,r*2,null,angle);break;
   case 'smoke':
   case 'grenade':draw(g,657,x,y,r*2.3,type==='smoke'?'#8797be':null,angle);if(o.fuse<.82)light(g,o,r*1.5,'#ff523d');break;
   case 'cloud':
    g.save();g.globalAlpha=Math.min(.98,(o.life-age)*1.3);
    clip(g,age<.58?'smoke.enter':'smoke.loop',age,x,y,2.65*r);
    g.restore();break;
   case 'revive':light(g,o,2.6*r,color);clip(g,'revive.wisp',age,x,y,2.5*r,color);break;
   case 'clone':{
    const img=window.jellyPlayerAtlas?.(o.seat);
    if(img){const n=Math.floor(age*7.5)%12;g.drawImage(img,n%4*189,Math.floor(n/4)*130,189,130,x-2*r,y-1.8*r,4*r,2.8*r)}
    break
   }
  }
 }
 if(over)for(const e of s.effects){
  const k=e.age/e.life,p=players.find(b=>b.seat===e.seat);
  g.save();g.globalAlpha=clamp01((1-k)*2.2);
  if(e.type==='ray'){
   const q={x:e.ex,y:e.ey},c=e.id===27?'#fa4c96':e.id===10?'#61cfea':'#d16eff';
   beam(g,e,e.bounce||q,.45*u,c);if(e.bounce)beam(g,e.bounce,q,.45*u,c);light(g,q,2.3*u,c)
  }else if(e.type==='revive')clip(g,'wisp.spawn',e.age,e.x,e.y,1.12*e.r,p?.color);
  else if(e.type==='blast'||e.type==='meteor'){
   const id=frameAt('blast.MineExplosion',e.age*1.32,false);
   draw(g,id,e.x,e.y,2.25*e.r);
   light(g,e,e.r*(1.6-k),'#ff9634');
   light(g,e,e.r*(1-k),'#fff8c9');
   ring(g,e,e.r*Math.sqrt(k),'#ffe282',Math.max(1,(1-k)*.5*u));
  }else ring(g,e,e.r*(1-(1-k)**3),'white',Math.max(1,(1-k)*u*.6));
  g.restore()
 }
 if(over&&s.stop){
  g.fillStyle='#44408644';g.fillRect(0,0,map.width,map.height);
  const b=players.find(p=>p.seat===s.stop.seat);
  if(b)ring(g,b,(11-s.stop.remaining)*u*6,'#c4efffaf',u*.3)
 }
 g.restore()
}
const clamp01=v=>Math.max(0,Math.min(1,v));

export function drawEntry(g,b,pos,index){
 const id=CLIPS['hero.spawn']?.[index]?.[0];
 return draw(g,id,pos.x,pos.y,5.35*b.r/.76,b.color,b.grounded?Math.atan2(b.nx,-b.ny):0,'pivot')
}
