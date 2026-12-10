// PlatformTransform #2353 / ResizablePlatform #2425. Original Q32.32 values.
// The source curve key records are value,time,inTangent,outTangent; normalized here to time,value,in,out.
// Remaining integration uses Jelly's floating body solver, not Unity DetPhysics.
export const PLATFORM_FORM=Object.freeze({id:21,cooldown:6,timeInExit:.30000001192092896,sizeChangeSpeed:5,maxSize:300,minSize:.4000000059604645,rotationSpeed:50,maxArea:250,maxSizeTime:4,bufferSize:8,faceHeight:.30000001192092896,ejectionOffset:0,massPerArea:.05000000074505806,cursorSensitivity:25,anticipation:24/60,enter:28/60,initialX:.7799999713897705,initialY:.47999998927116394,radius:.30000001192092896});
export const PLATFORM_CURVES=Object.freeze({eject:[[0,0,-1.0537885427474976,-1.0537885427474976],[1,1,2.3908638954162598,2.3908638954162598]],enter:[[0,2,-.0820031613111496,-.0820031613111496],[.236247718334198,3.2703731060028076,.07634323090314865,.07634323090314865],[.30000001192092896,3,-.06024206802248955,-.06024206802248955]],remove:[[0,1,2.0398757457733154,2.0398757457733154],[.5,0,-3.9444549083709717,-3.9444549083709717]]});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function curveValue(keys,t){if(t<=keys[0][0])return keys[0][1];for(let i=1;i<keys.length;i++){const a=keys[i-1],b=keys[i];if(t>b[0])continue;const d=b[0]-a[0],u=(t-a[0])/d,v=u*u,w=v*u;return (2*w-3*v+1)*a[1]+(w-2*v+u)*d*a[3]+(-2*w+3*v)*b[1]+(w-v)*d*b[2]}return keys.at(-1)[1]}
export const PLATFORM_CLIPS=Object.freeze({Anticipation:[[19,8],[20,8],[19,8]],Enter:Array.from({length:7},(_,i)=>[i,4]),HeightLoop:[7,8,7,9,10,9].map(i=>[i,8]),WidthAndHeightLoop:[7,8,7,11,12,13,14].map(i=>[i,8]),WidthLoop:[11,12,13,14,15,16].map(i=>[i,8]),ToExit:[[3,8],[17,8]],Exit:[[18,8]]});
export function platformFrame(name,time,loop=false){const list=PLATFORM_CLIPS[name]||PLATFORM_CLIPS.Enter,total=list.reduce((n,f)=>n+f[1],0);let t=Math.max(0,Math.floor(time*60+1e-8));t=loop?t%total:Math.min(t,total-1);for(const [id,n] of list){if(t<n)return id;t-=n}return list.at(-1)[0]}
export function platformArea(x,y,r){return 4*x*y+4*r*(x+y)+Math.PI*r*r}
export function platformMass(x,y,r){return 10+PLATFORM_FORM.massPerArea*platformArea(x,y,r)}
export function limitPlatformSize(x,y,r,scale=1){
 const k=PLATFORM_FORM,min=k.minSize,max=k.maxSize,area=k.maxArea*scale;
 x=clamp(x,min,max);y=clamp(y,min,max);
 if(platformArea(x,y,r)>area){y=(area-4*r*x-Math.PI*r*r)/(4*r+4*x);if(y<min){y=min;x=(area-4*r*y-Math.PI*r*r)/(4*r+4*y)}}
 return {x:Math.max(min,x),y:Math.max(min,y)}
}
export function resizeDimensions(p,x,y,r,worldUnit){
 const unit=worldUnit||p.worldUnit||1;p.worldUnit=unit;
 p.half=Math.max(.001,x*unit);p.halfY=Math.max(.001,y*unit);p.rad=Math.max(.001,r*unit);
 p.mass=platformMass(x,y,r);
 // ApproximateMOI body not in the supplied method index; physical box estimate in world units.
 p.inertia=Math.max(.001,p.mass*((x+r)**2+(y+r)**2)/3);
 const c=Math.cos(p.angle),s=Math.sin(p.angle);p.ax=p.x-c*p.half;p.ay=p.y-s*p.half;p.bx=p.x+c*p.half;p.by=p.y+s*p.half;
 return p
}
export function aimDirection(raw,b){const d=raw.direction||(raw.pointer?{x:raw.pointer.x-b.x,y:raw.pointer.y-b.y}:raw.move||{x:Number(!!raw.right)-Number(!!raw.left),y:Number(!!raw.down)-Number(!!raw.up)}),m=Math.hypot(d.x,d.y);if(!Number.isFinite(m)||m<.04)return {x:0,y:0};return {x:d.x/Math.max(1,m),y:d.y/Math.max(1,m)}}
export function slerpAngle(a,b,t){const delta=Math.atan2(Math.sin(b-a),Math.cos(b-a));return a+delta*clamp(t,0,1)}
export function platformActive(b){return Number.isInteger(b.formState)&&b.formState>=0&&b.formState<=3}
export function platformHurtboxOff(b){return platformActive(b)&&b.formState!==3}
export function nextPlatformState(s,dt,held){
 const k=PLATFORM_FORM,out={...s,clock:s.clock+dt,released:s.released||!held};
 if(s.state===3){if(out.clock>=k.anticipation-1e-8){out.state=0;out.clock=0;out.elapsed=0;out.create=true}return out}
 out.elapsed=(s.elapsed||0)+dt;
 if(s.state===0&&out.clock>=k.enter-1e-8){out.state=1;out.clock=0}
 if(out.state===1&&(out.released||out.elapsed>=k.maxSizeTime-1e-8)){out.state=2;out.clock=0;out.exit=true}
 return out
}
// Cursor/corner integration uses confirmed rate, limits, local axes and anchored resize.
// Exact active-corner branch logic is not present in metodos.json.
export function resizeWithCursor(p,cursor,d,dt,formScale){
 const k=PLATFORM_FORM,u=p.worldUnit,c=Math.cos(p.angle),s=Math.sin(p.angle);
 const vx=d.x*c+d.y*s,vy=-d.x*s+d.y*c;
 const x=p.half/u,y=p.halfY/u,r=p.rad/u;
 let lx=(cursor.x-p.x)*c+(cursor.y-p.y)*s,ly=-(cursor.x-p.x)*s+(cursor.y-p.y)*c;
 lx=clamp(lx+vx*k.cursorSensitivity*u*dt,-p.half-p.rad,p.half+p.rad);ly=clamp(ly+vy*k.cursorSensitivity*u*dt,-p.halfY-p.rad,p.halfY+p.rad);
 const sx=cursor.sx||Math.sign(lx)||1,sy=cursor.sy||Math.sign(ly)||-1;
 const activeX=Math.abs(lx)>=p.half*.8,activeY=Math.abs(ly)>=p.halfY*.8;
 const goal=limitPlatformSize(x+(activeX?sx*vx*k.sizeChangeSpeed*dt:0),y+(activeY?sy*vy*k.sizeChangeSpeed*dt:0),r,formScale);
 const dx=sx*(goal.x-x)*u,dy=sy*(goal.y-y)*u,shiftX=dx*c-dy*s,shiftY=dx*s+dy*c;
 p.x+=shiftX;p.y+=shiftY;p.homeX+=shiftX;p.homeY+=shiftY;resizeDimensions(p,goal.x,goal.y,r,u);
 const nx=clamp(lx-dx,-p.half-p.rad,p.half+p.rad),ny=clamp(ly-dy,-p.halfY-p.rad,p.halfY+p.rad);
 return {x:p.x+nx*c-ny*s,y:p.y+nx*s+ny*c,sx:Math.sign(nx)||sx,sy:Math.sign(ny)||sy,clip:activeX&&activeY?'WidthAndHeightLoop':activeY?'HeightLoop':'WidthLoop'}
}
export function ejectionPosition(p,elapsed,formScale){
 const k=PLATFORM_FORM,edge=p.halfY+p.rad,progress=curveValue(PLATFORM_CURVES.eject,elapsed/k.timeInExit),distance=edge*progress,up={x:Math.sin(p.angle),y:-Math.cos(p.angle)};
 return {x:p.x+up.x*(distance+k.ejectionOffset*p.worldUnit),y:p.y+up.y*(distance+k.ejectionOffset*p.worldUnit),done:distance+k.faceHeight*p.worldUnit*formScale>=edge||elapsed>=k.timeInExit,up}
}
export function beginRemoval(p){if(!p||p.swallowed||p.removeClock!=null)return;p.removeClock=0;p.removeShape=[p.half/p.worldUnit,p.halfY/p.worldUnit,p.rad/p.worldUnit]}
export function tickRemoval(p,dt){if(p.removeClock==null||p.swallowed)return false;p.removeClock+=dt;const end=PLATFORM_CURVES.remove.at(-1)[0];if(p.removeClock>=end){p.swallowed=true;return true}const k=Math.max(.001,curveValue(PLATFORM_CURVES.remove,p.removeClock));resizeDimensions(p,...p.removeShape.map(v=>v*k),p.worldUnit);return false}
