// Cartoon arena obstacle, attached to its platform. Source AnimationData #2095.
// Original sprite size 256×850, 95 pixels/unit, pivot (0.545802474, 0.828136981).
// Visible extent follows the sprite; the rectangular contact is still an approximation.
export const SPIKE=Object.freeze({id:15,cooldown:3,castTicks:[7,7,4,4],recoverTicks:[10,4,4,4],cast:22/60,recover:22/60,extent:850*.8281369805335999/95,width:256/190});
export function spikeFrame(phase,clock){const ticks=phase==='cast'?SPIKE.castTicks:SPIKE.recoverTicks;let t=Math.max(0,Math.floor(clock*60+1e-8));for(let i=0;i<ticks.length;i++){if(t<ticks[i])return i+(phase==='cast'?0:4);t-=ticks[i]}return phase==='cast'?3:7}
export function spikeAnchor(body,p,unit,slot){
 if(!body.grounded||body.platformId!==p.id||p.swallowed||!(unit>0)||!Number.isFinite(body.nx)||!Number.isFinite(body.ny))return null;
 const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=body.x-p.x,dy=body.y-p.y;
 const localX=dx*c+dy*s,nx=-(body.nx*c+body.ny*s),ny=-(-body.nx*s+body.ny*c),len=Math.hypot(nx,ny)||1,scale=p.sizeFactor||1;
 return {seat:body.seat,slot,platformId:p.id,localX:Math.max(-p.half,Math.min(p.half,localX))/scale,nx:nx/len,ny:ny/len,baseUnit:unit/scale,age:0};
}
export function spikePose(spike,p){
 if(!p||p.swallowed||p.id!==spike.platformId)return null;
 const size=p.sizeFactor||1,c=Math.cos(p.angle),s=Math.sin(p.angle),x=Math.max(-p.half,Math.min(p.half,spike.localX*size))+spike.nx*p.rad,y=spike.ny*p.rad;
 return {x:p.x+x*c-y*s,y:p.y+x*s+y*c,nx:spike.nx*c-spike.ny*s,ny:spike.nx*s+spike.ny*c,length:SPIKE.extent*spike.baseUnit*size*Math.min(1,Math.max(0,spike.age/.12)),halfWidth:SPIKE.width*spike.baseUnit*size};
}
export function replaceSpike(list,s){return [...list.filter(v=>v.seat!==s.seat||v.slot!==s.slot),s]}
export function spikeTouches(q,b){if(!q||b.eliminated||q.length<=0)return false;const dx=b.x-q.x,dy=b.y-q.y,t=dx*q.nx+dy*q.ny,side=-dx*q.ny+dy*q.nx,a=Math.max(0,-t,t-q.length),z=Math.max(0,Math.abs(side)-q.halfWidth);return a*a+z*z<=b.r*b.r}
export function validSpike(s){return !!s&&[s.seat,s.slot,s.platformId].every(Number.isSafeInteger)&&s.seat>=0&&s.seat<=1&&s.slot>=0&&s.slot<=2&&s.platformId>=0&&s.platformId<32&&[s.localX,s.nx,s.ny,s.baseUnit,s.age].every(Number.isFinite)&&Math.abs(s.localX)<10000&&Math.abs(Math.hypot(s.nx,s.ny)-1)<.01&&s.baseUnit>0&&s.baseUnit<1000&&s.age>=0}

export const SPIKE_ART=Object.freeze({sprite:{sx:0,sy:128,sw:170,sh:51,w:256,h:850,ppu:95,pivotX:.5458024740219116,pivotY:.8281369805335999},cast:{sw:62,sh:58,stride:64,w:233,h:217,ppu:60,pivotX:.46093565225601196,pivotY:.2864595651626587}});
