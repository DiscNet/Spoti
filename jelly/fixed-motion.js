// Signed Q32.32 in world units. Use Unity's upward Y at the arithmetic
// boundary so the low bit of a negative product is rounded the same way.
// No BigInts are stored on bodies or sent over the network.
const one=1n<<32n,mask=1n<<31n;
const fx=n=>BigInt(Math.round(n*4294967296));
const num=n=>Number(n)/4294967296;
const mul=(a,b)=>BigInt.asIntN(64,(a*b)>>32n);
const abs=n=>n<0n?-n:n;
function div(a,b){
 const den=abs(b),quotient=((abs(a)<<32n)+(den>>1n))/den;
 return (a<0n)!==(b<0n)?-quotient:quotient
}
// PlayerPhysics #2185, PlayerBody.UpdateSim and GameTime.FixedTimeStep.
const fullStep=div(one,60n*one),gravity=7301444608n,terminal=45n*one;
const jump=45n*one,jumpExtraX=2576980480n,jumpOffset=42949672n;
const separation=fx(Math.fround(.05)),air=3n*one,maximum=19n*one;
const externalDrag=4080218931n,iceDrag=fx(Math.fround(.87));
const delta=dt=>dt===1/60?fullStep:fx(dt);

export function launchSpeed(normal,speed,scale){
 const nx=fx(normal.nx),ny=fx(-normal.ny),t=fx(speed/scale);
 const up=ny>=0n?one:ny< -one?0n:one+ny;
 const x=mul(ny,t)+mul(mul(nx,jumpExtraX),jump);
 const y=mul(-nx,t)+mul(up,jump);
 return {x:num(x)*scale,y:-num(y)*scale,
  offsetX:num(mul(x,jumpOffset)+mul(nx,separation))*scale,
  offsetY:-num(mul(y,jumpOffset)+mul(ny,separation))*scale}
}

// PlayerPhysics.Move resets speed on reversal, then accelerates along the
// tangent. Letting go uses a per-tick multiplier specific to the surface.
export function groundSpeed(speed,direction,scale,dt,ice){
 let s=fx(speed/scale);
 if(!direction)return num(mul(s,ice?iceDrag:mask))*scale;
 const sign=direction<0?-1n:1n;
 if(sign*s<0n)s=0n;
 s+=mul(sign*180n*one,delta(dt));
 return num(abs(s)>maximum?sign*maximum:s)*scale
}
export function airVelocity(vx,vy,axis,scale,gravityFactor,steering=1,takeoff=false){
 let x=fx(vx/scale),y=fx(-vy/scale);
 if(!takeoff){
  const g=mul(gravity,fx(gravityFactor));
  // AddGravityFactor applies damping to the updated vertical self velocity.
  y-=g;
  y+=mul(-div(g,terminal),y)
 }
 if(steering){
  const k=steering===1?one:fx(steering);
  x+=mul(mul(fx(axis),air),k);
  x+=mul(-mul(div(air,maximum+air),k),x)
 }
 return {x:num(x)*scale,y:-num(y)*scale}
}
export function travelStep(vx,vy,dt,scale){
 const t=delta(dt);
 return {x:num(mul(fx(vx/scale),t))*scale,y:-num(mul(fx(-vy/scale),t))*scale}
}
export function attenuate(b,scale){
 if(b.externalVx)b.externalVx=num(mul(fx(b.externalVx/scale),externalDrag))*scale;
 if(b.externalVy)b.externalVy=-num(mul(fx(-b.externalVy/scale),externalDrag))*scale;
 b.vx=b.selfVx+b.externalVx;b.vy=b.selfVy+b.externalVy;
 if(b.grounded)b.surfaceSpeed=-b.ny*b.vx+b.nx*b.vy
}
export function alignInput(x,y,nx,ny){
 const d=Math.hypot(x,y);
 if(d<.01)return 0;
 const tangent=(-ny*x+nx*y)/d,pressing=x*nx+y*ny<=0;
 return Math.abs(tangent)>=(pressing?Math.fround(.01):Math.fround(.2))?Math.sign(tangent):0
}


// AnimationCurveFixed.Evaluate. Integer multiples of a tick use the
// accumulated fixed timestep, which differs slightly from rounding i/60.
export function fixedCurve(keys,t){
 const ticks=Math.round(t*60);
 const time=Math.abs(t*60-ticks)<1e-8?BigInt(ticks)*fullStep:fx(t);
 if(time<=keys[0][0])return num(keys[0][1]);
 if(time>=keys.at(-1)[0])return num(keys.at(-1)[1]);
 let i=1;
 while(time>keys[i][0])i++;
 const [a,v,,out]=keys[i-1],[b,w,input]=keys[i],d=b-a;
 const u=div(time-a,d),s=mul(u,u),c=mul(s,u);
 return num(mul(2n*c-3n*s+one,v)+mul(c-2n*s+u,mul(out,d))+
  mul(c-s,mul(input,d))+mul(3n*s-2n*c,w))
}
export function fixedProduct(x,y){return num(mul(fx(x),fx(y)))}
