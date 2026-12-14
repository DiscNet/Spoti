import {timeStopFrame,drawTimeStopNegative,temporalProtected,drawTimeChargeAura} from './time-stop-visual.js?v=4';
import {CLIPS as BASE,CELLS as ORIGINAL} from './clips.js';
import {BURSTS,TIMELINES} from './bursts.js';
import {curveValue} from './platform-transform.js?v=1';
import {previewThrow} from './interactions.js';
import {connectedCoils} from './actions.js';
const CLIPS={...BASE,...TIMELINES},CELLS={...ORIGINAL,...BURSTS};
let atlas,extra;
const cache=new Map(),TAU=Math.PI*2;
export function loadCastArt(){
 extra=new Image();extra.src=new URL('./bursts.webp',import.meta.url).href;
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
 const data=CELLS[id],sheet=BURSTS[id]?extra:atlas;
 if(!data||!sheet?.naturalWidth)return;
 const [x,y,w,h]=data,key=id+':'+color;
 if(cache.has(key))return cache.get(key);
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d');ctx.drawImage(sheet,x,y,w,h,0,0,w,h);
 if(color?.startsWith('!')){
  ctx.globalCompositeOperation='source-in';ctx.fillStyle=color.slice(1);ctx.fillRect(0,0,w,h);
 }else if(/^#[a-f0-9]{6}$/i.test(color)){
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
// Repurpose alpha masks for emissive layers without tinting outlines or eyes.
const beamPalettes=[["#ff8200","#ffe700","#ffbd00","#ffffff"],["#7100ff","#c699ff","#ff0094","#ffffff"],["#007fff","#53f0f7","#007ce0","#ffffff"],["#ffffff","#c8c8c8","#848484","#ffffff"],["#ff0400","#ff7700","#ffa800","#ffffff"],["#7e00ff","#dc74cd","#fe00ff","#ffffff"],["#f040ff","#f892ff","#ff9bdf","#ffffff"],["#ff0000","#fea63e","#ffbd00","#ffffff"],["#787878","#000000","#000000","#ffffff"],["#6dff55","#69ff00","#bbff00","#ffffff"],["#007fff","#0061ff","#0023c8","#ffffff"],["#000000","#000000","#000000","#ffffff"]];
const once=(g,key,t,...args)=>draw(g,frameAt(key,t,false),...args);
function sparks(g,p,q,u,t){
 const len=Math.hypot(q.x-p.x,q.y-p.y),angle=Math.atan2(q.y-p.y,q.x-p.x);
 if(len<.01)return;
 line(g,p,q,.6*u,'#5beaff66');
 line(g,p,q,.105*u,'#e0ffff');
 g.save();g.translate(p.x,p.y);g.rotate(angle);
 for(const [name,c,scale] of [['zap.lightning2','#3189ec',1.55],['zap.lightning1','#a6ffff',1],['zap.flicker','#ffffff',.76]]){
  const img=cell(frameAt(name,t),'!'+c);
  if(img){const h=Math.min(2.1*u,len*.14)*scale;g.drawImage(img,0,-h/2,len,h)}
 }
 g.restore()
}
function boulder(biome){return [628,655,606,603,623][biome]||628}
export function drawStone(g,p,map){
 if(!draw(g,boulder(p.material??map.biome),p.x,p.y,p.rad*2,null,p.angle)){
  g.fillStyle='#706058';g.beginPath();g.arc(p.x,p.y,p.rad,0,TAU);g.fill()
 }
}
export function drawJet(g,p,v){
 const u=p.r/.76,clock=p.age||0;
 if(!Number.isFinite(p.dx+p.dy+u))return;
 g.save();
 for(let i=0;i<5;i++){
  const k=(clock*2.4+.2*i)%1;
  if(clock<k*.38)continue;
  const d=u*(1.75+k*5),w=u*Math.sin(i*7+k)*k*.56;
  g.globalAlpha=.72*(1-k);
  once(g,'puff.trail',k*.53,v.x-p.dx*d+p.dy*w,v.y-p.dy*d-p.dx*w,u*(.7+k*1.1),'!#fffaee',k*3)
 }
 g.restore()
}
export {temporalProtected};
export function drawTemporal(g,w){
 const stop=w.state.stop;if(!stop)return false;
 const width=w.viewport?.width??w.map?.width??g.canvas?.width,height=w.viewport?.height??w.map?.height??g.canvas?.height,origin=w.players.find(b=>b.seat===stop.seat);
 return drawTimeStopNegative(g,timeStopFrame(stop,width,height,origin,w.reduce),width,height);
}
export function drawTemporalAura(g,b,position,reduce=false){
 if(b.action?.id!==8||b.eliminated||b.hiddenTime||b.blink)return false;
 return drawTimeChargeAura(g,position,b.r,b.action.age,reduce);
}
export function drawTemporalClock(g,w,position){
 const stop=w.state.stop;if(!stop||!w.map)return;
 const origin=w.players.find(b=>b.seat===stop.seat);
 if(!temporalProtected(stop,origin))return;
 const u=w.map.scale||origin.r/.76,v=position||origin,r=.66*u;
 const x=v.x,y=v.y-3.3*u;
 g.save();g.globalCompositeOperation='source-over';g.lineWidth=Math.max(1,.13*u);
 g.fillStyle='#f9f6ef';g.strokeStyle='#36333a';
 g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.stroke();
 // Minimal clock marks, and a single hand driven by the remaining simulation time.
 g.beginPath();
 for(let i=0;i<12;i++){const a=i*TAU/12,d=i%3===0?.65:.79;g.moveTo(x+Math.cos(a)*r*d,y+Math.sin(a)*r*d);g.lineTo(x+Math.cos(a)*r*.88,y+Math.sin(a)*r*.88)}
 g.lineWidth=Math.max(.7,.075*u);g.stroke();
 const a=-Math.PI/2+TAU*(1-stop.remaining/10);
 g.lineCap='round';g.lineWidth=Math.max(1,.12*u);g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*r*.72,y+Math.sin(a)*r*.72);g.stroke();
 g.beginPath();g.arc(x,y,Math.max(1,.09*u),0,TAU);g.fillStyle='#36333a';g.fill();
 g.restore()
}
function nativeMotion(g,b,v,key,clock){
 const id=frameAt('hero.'+key,clock,key!=='land'),data=CELLS[id];
 if(!data)return false;
 const tilt=Math.atan2(b.nx||0,-(b.ny??-1)),scale=b.r/.76;
 // Anchor the trimmed sprite exactly at the local contact point.
 const x=v.x-(b.nx||0)*b.r,y=v.y-(b.ny??-1)*b.r;
 return draw(g,id,x,y,Math.max(data[6],data[7])*scale,b.color,tilt,'base',b.facing<0)
}
export function celebrate(g,b,pos,t){
 return nativeMotion(g,b,pos,'celebration',t)
}
export function drawFootwork(g,b,pos,reduced){
 if(!b.grounded||b.hiddenTime||b.blink||b.action)return false;
 const k=b.animState;
 if(k==='idle'&&b.brakeTime>0)return nativeMotion(g,b,pos,'stop',0);
 if(k==='walk'||k==='land')return nativeMotion(g,b,pos,k,reduced?0:b.animClock);
 return false
}
export function specialSprite(g,b,v,map,w){
 const a=b.action,u=b.r/.76,c=b.color;
 if(b.hiddenTime>0)return true;
 if(b.blink>0){
  if(b.blink<.16||b.blink>1.04)ring(g,v,1.7*b.r,'#e1feff',u*.15);
  return true
 }
 if(b.reviving>0)light(g,v,u*(2+2*b.reviving),'#abfffb');
 if(!atlas?.naturalWidth)return false;
 if(b.bite){
  const k='hero.'+b.bite.stage,id=frameAt(k,b.bite.clock,false),cell=CELLS[id];
  if(cell)return draw(g,id,v.x,v.y,Math.max(cell[6],cell[7])*u,c,Math.atan2(b.nx,-b.ny),'pivot',b.facing<0)
 }
 if(b.ragdoll){
  const key=b.ragdoll.fast?'hero.ragdollFast':'hero.ragdollSlow';
  return clip(g,key,w?.reduce?0:b.ragdoll.age,v.x,v.y,2.45*u,c,0,'center',b.facing<0)
 }
 if(!a){
  if(b.drillExit>0)return once(g,'drill.exit',.2-b.drillExit,v.x,v.y,4.4*u,c,b.drillAngle-Math.PI/2);
  if(b.turnTime>0&&b.grounded&&b.activeAbilitySlot==null){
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
 if(id===30)return clip(g,age<.3?'drill.enter':'drill.loop',t,v.x,v.y,4.4*u,c,angle-Math.PI/2);
 if(id===5){
  if(phase==='roll'){
   clip(g,a.charge>.7?'roll.bigWave':'roll.wave',t,v.x,v.y,(4+3*a.charge)*u,null,tilt,'center',a.dir<0);
   return clip(g,'roll.rollFast',t,v.x,v.y,2.6*u,c,tilt+t*16)
  }
  return body(age<.13?'roll.startup':'roll.loop',age,2.65)
 }
 if(id===23){
  const drop=phase==='drop';
  if(drop){
   light(g,v,3*u,'#ff943c');
   clip(g,'flame.loop',t,v.x,v.y,6*u,null,0,'base')
  }
  const key=drop?'release':age<.083?(a.ground?'gEnter':'aEnter'):age<.52?'air':age<.76?'aStartHold':'hold';
  return clip(g,'meteor.'+key,t,v.x,v.y,4.2*u,c,0)
 }
 if(id===8){
  return body(age<.333?'time.idleToFall':age<1?'time.fallToLoop':age>8.74?'time.castSpell':'time.loop',age>8.74?age-8.74:age<.333?age:age-.333,3.7)
 }
 if(id===13)return body('revive.shoot',t,3.8);
 if(id===11)return body(t<.09?'gust.castAir':'gust.exit',t,2.95);
 if(id===1||id===7)return body(exit?'place.recover':'place.cast',t,2.8);
 if(id===6){
  if(!exit){
   const h=(2+4.84*clamp01(age/.35))*u;
   const pos={x:v.x-(b.grounded?-b.nx:0)*h,y:v.y+(b.grounded?b.ny:-1)*h};
   const item=w?.state.items.find(o=>o.id===a.carried);
   if(item)draw(g,({mine:611,grenade:657,smoke:673})[item.type]||boulder(map.biome),pos.x,pos.y,2.2*item.r,item.color,tilt);
   else draw(g,boulder(map.biome),pos.x,pos.y,5.12*u,null,tilt);
  }
  const key=exit?(t<8/60?'beginThrow':'exit'):age<.4?'enter':age>1?'charge':'idle';
  return body('lift.'+key,exit&&t>=8/60?t-8/60:t,6.8,side)
 }
 if([10,27,36].includes(id)){
  const name=({10:'gun',27:'shrink',36:'copy'})[id]+'.gunTransform'+(exit?'Fire':age>=(id===10?40:id===27?35:45)/60?'Loop':'');
  return draw(g,frameAt(name,t,name.endsWith('Loop')),v.x,v.y,u*(exit?5.4:4.9),c,side?angle-Math.PI:angle,'pivot',side)
 }
 if(id===4||id===19||id===12){
  const name=(id===12?'mine.':'toss.')+(a.ground?'g':'a')+(exit?'Exit':age<(id===12?.083:.25)?'Enter':'Loop');
  if(!exit){
   const n={x:v.x+Math.cos(angle)*u*3,y:v.y+Math.sin(angle)*u*3};
   draw(g,id===12?611:id===19?673:657,n.x,n.y,1.9*u,id===12?c:null,angle);
   if(id!==12){
    for(const [i,point] of previewThrow(map,b,a).entries()){
     ring(g,point,u*(.16-i*.012),'#fffef2',Math.max(.7,u*.094))
    }
   }
  }
  return body(name,t,3.25,side)
 }
 if(id===34){
  const active=phase==='beam',key=exit?'exit':active?'loop':'enter';
  const up=a.ground&&Math.sin(angle-tilt)<-.82?'Up':'';
  const orb={x:v.x+Math.cos(angle)*2.25*u,y:v.y+Math.sin(angle)*2.25*u};
  if(a.ground){
   body('beam.'+key+up,t,3.2,side);
   if(key!=='enter')clip(g,'beam.hand_'+key+up,t,orb.x,orb.y,4.6*u,c,angle+Math.PI);
  }else clip(g,'beam.'+key+'Air',t,v.x,v.y,3.7*u,c,angle-Math.PI/2);
  const colors=beamPalettes[b.seat%beamPalettes.length]||beamPalettes[0];
  if(active&&Number.isFinite(a.ex+a.ey)){
   const end=a.join||{x:a.ex,y:a.ey};
   const width=map.scale*clamp01(t*9);
   if(width>0){
    line(g,orb,end,width*2.42,colors[0]+'be');
    line(g,orb,end,width*2.1,colors[2]);
    line(g,orb,end,width*1.75,colors[1]);
    line(g,orb,end,width*1.17,colors[3]);
   }
   if(a.join&&!a.join.secondary){
    beam(g,a.join,{x:a.join.ex,y:a.join.ey},map.scale*4.5,'#64ceff');
    clip(g,'wave.impact',t,a.join.x,a.join.y,5*u);
    light(g,a.join,6*u,'#bdfeff');
    clip(g,'orb.sparks',t,a.join.x,a.join.y,8*u,'!#f5ffff')
   }
  }
  const r=(exit?clamp01(1-t/.28):active?1:clamp01(age/1.2))*u;
  light(g,orb,4*r,colors[0]);
  const keys=['red','orange','yellow','white'];
  for(const [i,k] of keys.entries()){
   const name=(!a.ground&&i===1?'airOrb.':'orb.')+k+(exit?'Exit':active?'':'Enter');
   draw(g,frameAt(name,t,active),orb.x,orb.y,(5-i*.6)*r,'!'+colors[i],angle)
  }
  clip(g,active?'orb.sparks':'beam.sparks_enter',t,orb.x,orb.y,6*r,'!'+colors[2],angle)
  return true
 }
 return false
}
export function drawActions(g,w,over=false){
 const {state:s,players,map}=w,u=map.scale;
 g.save();g.lineCap='round';
 if(!over){
  for(const b of players)if(b.hook&&!b.eliminated){
   const h=b.hook;
   g.beginPath();g.moveTo(b.x,b.y);
   if(h.nodes)for(let i=1;i<h.nodes.length-1;i++)g.lineTo(h.nodes[i].x,h.nodes[i].y);
   else if(Array.isArray(h.path))for(const p of h.path.slice(0,82))if(Array.isArray(p))g.lineTo(p[0],p[1]);
   g.lineTo(h.x,h.y);g.lineJoin='round';
   g.lineWidth=.32*u;g.strokeStyle='#162c41';g.stroke();
   g.lineWidth=.2*u;g.strokeStyle=b.color;g.stroke();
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
    if(coil&&o.tip){
     light(g,o.tip,1.8*r,'#92f6ff');
     const key=age<.4?'EnterOrb':age<.667?'TransitionOrb':'LoopOrb';
     clip(g,'zap.'+key,age<.4?age:age-.4,o.tip.x,o.tip.y,2.6*r,'!#bbffff',angle)
    }
    break
   }
   case 'mine':
    draw(g,611,x,y,2.35*r,color);
    ring(g,o,r*.36,o.age<2?'#fff09d':Math.sin(age*15)>0?'#f85037':'#ffc639',Math.max(1,r*.25));break;
   case 'boulder':draw(g,boulder(o.material),x,y,r*2,null,angle);break;
   case 'smoke':
   case 'grenade':draw(g,type==='smoke'?673:657,x,y,r*2.3,null,angle);if(o.fuse<.82)light(g,o,r*1.5,'#ff523d');break;
   case 'cloud':
    g.save();g.globalAlpha=Math.min(.98,(o.life-age)*1.3);
    clip(g,age<.58?'smoke.enter':'smoke.loop',age,x,y,2.65*r,null,angle);
    g.restore();break;
   case 'revive':light(g,o,2.6*r,color);clip(g,'revive.wisp',age,x,y,2.5*r,color);break;
   case 'clone':{
    if(players.find(p=>p.seat===o.seat)?.hiddenTime)break;
    if(o.grounded&&['walk','run','land'].includes(o.animState)&&nativeMotion(g,o,o,o.animState==='land'?'land':'walk',o.animClock*(o.animState==='run'?1.6:1)))break;
    const img=window.jellyPlayerAtlas?.(o.seat);
    if(img){
     const n=Math.floor(age*7.5)%12;
     g.save();g.translate(x,y);if(o.grounded)g.rotate(Math.atan2(o.nx,-o.ny));
     if(o.facing<0)g.scale(-1,1);
     g.drawImage(img,n%4*189,Math.floor(n/4)*130,189,130,-2*r,-1.8*r,4*r,2.8*r);
     g.restore()
    }
    break
   }
  }
 }
 if(over)for(const e of s.effects){
  const k=e.age/e.life,p=players.find(b=>b.seat===e.seat);
  const {x,y,r,age,type}=e;
  const color=e.color||p?.color||'#a0f4ff';
  g.save();g.globalAlpha=clamp01((1-k)*2.8);
  if(type==='ray'){
   const q={x:e.ex,y:e.ey},c=e.id===27?'#fa4c96':e.id===10?'#61cfea':'#d16eff';
   const width=(.25+.5*(1-k))*u;
   beam(g,e,e.bounce||q,width,c);if(e.bounce)beam(g,e.bounce,q,width,c);
   light(g,q,3*u,c);once(g,'orb.sparks',age*2,q.x,q.y,u*(2+k*3),'!'+c);
   clip(g,'zap.LoopOrb',age,q.x,q.y,1.7*u,'!#ffffff');
  }else if(type==='revive'){
   light(g,e,r,'#cdfdf8');once(g,'wisp.spawn',age,x,y,1.12*r,color);
  }else if(type==='blast'||type==='cloudBlast'||type==='smokeBurst'){
   const key=type==='blast'?'blast.MineExplosion':type==='cloudBlast'?'smog.Explosion':'smoke.explosion';
   once(g,key,age,x,y,2.42*r);
   if(type!=='smokeBurst'){
    light(g,e,r*(1.43-k),'#ff9634');
    if(!w.reduce&&k<.26)light(g,e,r*(1.18-k*4),'#fff9d0');
    if(k<.5)ring(g,e,r*Math.sqrt(k*2),'#ffe282',Math.max(.5,(1-2*k)*.5*u))
   }
  }else if(['dust','land','splash','spike'].includes(type)){
   const direction=e.angle??-Math.PI/2,count=w.reduce?1:type==='land'?2:4;
   g.globalAlpha*=.68;
   const name=type==='spike'?'puff.spike':type==='land'?'puff.side':'puff.trail';
   for(let i=0;i<count;i++){
    const t=(i/(count-1||1)-.5)*2,a=direction+t*1.36,d=(.33+1.1*k-k*k*.47)*r*(.76+.32*Math.sin(i*5.34));
    const pos={x:x+Math.cos(a)*d,y:y+Math.sin(a)*d+(type==='splash'?r*k*k:0)};
    const c=type==='splash'?'#c2faff':'#fffbef';
    once(g,name,k*.48,pos.x,pos.y,r*(type==='spike'?.71:.49),'!'+c,direction+Math.PI/2,'center',i%2===0)
   }
  }else if(type==='gust'||type==='meteor'||type==='wave'){
   const d=r*(1-(1-k)**3);
   once(g,'wave.impact',k*.699,x,y,Math.max(.15*r,2.08*d));
   if(!w.reduce&&type!=='wave')for(let i=0;i<8;i++){
    const a=TAU*i/8+.29;
    once(g,'puff.side',k*.47,x+Math.cos(a)*d*.88,y+Math.sin(a)*d*.88,Math.min(5*u,.5*r),'!#fffbee',a)
   }
  }else if(type==='phase'){
   once(g,'flash.XGunExplosion',k*.69,x,y,2.4*r);
   light(g,e,r*(1-k),'#95ffff')
  }else if(type==='vanish'||type==='scale'||type==='copy'){
   const d=(type==='vanish'?1-k:k)*r;
   light(g,e,d*.88,color);
   once(g,'orb.sparks',k*.72,x,y,Math.max(2*u,2*d),'!'+color,TAU*.15*k);
   if(type==='copy')once(g,'flash.XGunExplosion',k*.69,x,y,1.6*r,'!#ffd6ff');
   ring(g,e,d,'#fffcef',Math.max(.35,(1-k)*u*.27))
  }
  g.restore()
 }
 g.restore()
}
const clamp01=v=>Math.max(0,Math.min(1,v));

export function drawEntry(g,b,pos,index){
 const id=CLIPS['hero.spawn']?.[index]?.[0];
 return draw(g,id,pos.x,pos.y,5.35*b.r/.76,b.color,b.grounded?Math.atan2(b.nx,-b.ny):0,'pivot')
}
