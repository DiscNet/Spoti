import {capsuleLineInterval} from './crush.js?v=3';
import {islandContact,setPlatformPose,platformVelocityAt} from './platform-physics.js?v=14';
// Cartoon arena obstacle, attached to its platform. Source AnimationData #2095.
// Original sprite size 256×850, 95 pixels/unit, pivot (0.545802474, 0.828136981).
// The visible extent starts at the opposite capsule boundary. Contact geometry is adapted to the Canvas solver.
export const SPIKE=Object.freeze({id:15,cooldown:3,castTicks:[7,7,4,4],recoverTicks:[10,4,4,4],cast:22/60,recover:22/60,extent:850*.8281369805335999/95,width:256/190});
export function spikeFrame(phase,clock){const ticks=phase==='cast'?SPIKE.castTicks:SPIKE.recoverTicks;let t=Math.max(0,Math.floor(clock*60+1e-8));for(let i=0;i<ticks.length;i++){if(t<ticks[i])return i+(phase==='cast'?0:4);t-=ticks[i]}return phase==='cast'?3:7}
export function spikeAnchor(body,p,unit,slot){
 if(!body.grounded||body.platformId!==p.id||p.swallowed||!(unit>0)||!Number.isFinite(body.nx)||!Number.isFinite(body.ny))return null;
 const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=body.x-p.x,dy=body.y-p.y;
 const localX=dx*c+dy*s,nx=-(body.nx*c+body.ny*s),ny=-(-body.nx*s+body.ny*c),len=Math.hypot(nx,ny)||1,scale=p.sizeFactor||1;
 return {seat:body.seat,slot,platformId:p.id,localX:Math.max(-p.half,Math.min(p.half,localX))/scale,localY:Math.max(-(p.halfY||0),Math.min(p.halfY||0,-dx*s+dy*c))/scale,nx:nx/len,ny:ny/len,baseUnit:unit/scale,age:0};
}
export function spikePose(spike,p){
 if(!p||p.swallowed||p.id!==spike.platformId)return null;
 const size=p.sizeFactor||1,c=Math.cos(p.angle),s=Math.sin(p.angle),ax=Math.max(-p.half,Math.min(p.half,spike.localX*size)),ay=Math.max(-(p.halfY||0),Math.min(p.halfY||0,(spike.localY||0)*size));
 // Trace across the whole support, including its opposite rounded end.
 // Merely adding one radius to the original end puts the root inside a long island.
 const range=capsuleLineInterval({x:0,y:0,angle:0,half:p.half,halfY:p.halfY,rad:p.rad},{x:ax,y:ay},spike.nx,spike.ny);
 if(!range)return null;
 const x=ax+spike.nx*range[1],y=ay+spike.ny*range[1],fullLength=SPIKE.extent*spike.baseUnit*size;
 return {x:p.x+x*c-y*s,y:p.y+x*s+y*c,nx:spike.nx*c-spike.ny*s,ny:spike.nx*s+spike.ny*c,length:fullLength*Math.min(1,Math.max(0,spike.age/.12)),fullLength,halfWidth:SPIKE.width*spike.baseUnit*size};
}
export function replaceSpike(list,s){return [...list.filter(v=>v.seat!==s.seat||v.slot!==s.slot),s]}
// Contact proxy matches the rounded outline and never extends behind the root.
export function spikeCollider(q){
 if(!q||q.length<=0)return null;
 const rad=Math.min(q.halfWidth,q.length/2),half=Math.max(0,q.length/2-rad);
 return {x:q.x+q.nx*q.length/2,y:q.y+q.ny*q.length/2,angle:Math.atan2(q.ny,q.nx),half,rad};
}
export function spikeTouches(q,b){
 const p=spikeCollider(q);if(!p||b.eliminated)return false;
 const dx=b.x-p.x,dy=b.y-p.y,c=Math.cos(p.angle),s=Math.sin(p.angle),t=Math.max(-p.half,Math.min(p.half,dx*c+dy*s));
 return Math.hypot(dx-c*t,dy-s*t)<=p.rad+b.r;
}
export function spikeSweptTouches(q,b,old){
 if(spikeTouches(q,b))return true;
 if(!q||!old||b.eliminated||old.epoch!==(b.visualEpoch||0))return false;
 // Subdivide avatar travel in game units; discrete final position alone misses narrow obstacles.
 const dx=b.x-old.x,dy=b.y-old.y,n=Math.min(96,Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(.25,b.r*.35))));
 for(let i=0;i<n;i++)if(spikeTouches(q,{...b,x:old.x+dx*i/n,y:old.y+dy*i/n}))return true;
 return false;
}
// Attached spikes are child colliders of their supporting island. Transfer
// separation and contact velocity to the existing movable island bodies.
export function resolveSpikeContacts(spikes,platforms,scale){
 const living=platforms.filter(p=>!p.swallowed),byId=new Map(living.map(p=>[p.id,p]));
 for(let iter=0;iter<3;iter++){
  let changed=false;
  for(const spike of spikes){
   const support=byId.get(spike.platformId);if(!support||!(support.mass>0))continue;
   for(const other of living){
    if(other===support||!(other.mass>0))continue;
    const pose=spikePose(spike,support),proxy=spikeCollider(pose);if(!proxy)continue;
    const hit=islandContact(proxy,other);if(!hit)continue;
    const {nx,ny,depth}=hit,ia=1/support.mass,ib=1/other.mass,sum=ia+ib;
    const distance=depth+Math.max(.002,scale*.0002);
    setPlatformPose(support,support.x-nx*distance*ia/sum,support.y-ny*distance*ia/sum,support.angle);
    setPlatformPose(other,other.x+nx*distance*ib/sum,other.y+ny*distance*ib/sum,other.angle);
    const point={x:proxy.x+nx*proxy.rad,y:proxy.y+ny*proxy.rad};
    const va=platformVelocityAt(support,point.x,point.y),vb=platformVelocityAt(other,point.x,point.y);
    const closing=(va.x-vb.x)*nx+(va.y-vb.y)*ny;
    if(closing>0){const j=closing/sum;support.vx-=nx*j*ia;support.vy-=ny*j*ia;other.vx+=nx*j*ib;other.vy+=ny*j*ib;
     // Existing arcade angular response, without double-applying linear velocity.
     const torque=(p,sign)=>{const rx=point.x-p.x,ry=point.y-p.y,arm=Math.max(1,p.half+p.rad);p.omega+=sign*Math.max(-1,Math.min(1,(rx*ny-ry*nx)/arm))*Math.min(j/p.mass,scale*15)/Math.max(1,scale)*.24};
     torque(support,-1);torque(other,1);
    }
    changed=true;
   }
  }
  if(!changed)break;
 }
}
export function validSpike(s){return !!s&&[s.seat,s.slot,s.platformId].every(Number.isSafeInteger)&&s.seat>=0&&s.seat<=1&&s.slot>=0&&s.slot<=2&&s.platformId>=0&&s.platformId<32&&[s.localX,s.nx,s.ny,s.baseUnit,s.age].every(Number.isFinite)&&Math.abs(s.localX)<10000&&Math.abs(Math.hypot(s.nx,s.ny)-1)<.01&&s.baseUnit>0&&s.baseUnit<1000&&s.age>=0}

export const SPIKE_ART=Object.freeze({sprite:{sx:0,sy:128,sw:170,sh:51,w:256,h:850,ppu:95,pivotX:.5458024740219116,pivotY:.8281369805335999},cast:{sw:62,sh:58,stride:64,w:233,h:217,ppu:60,pivotX:.46093565225601196,pivotY:.2864595651626587}});
