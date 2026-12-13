// Rope #2458, HookshotInstant #2553 and DetPhysics.SimulateRope.
// Coordinates stay in the arena's pixel space. Only the host integrates
// Verlet history, guests receive a short list of visible point pairs.
import {roundedGap,roundedNearest} from './rounded-rect.js?v=1';
import {ABILITIES} from './roster.js';
import {live,dist,launch,clamp,norm} from './interactions.js';

const initialPoints=12,iterations=7,minSegments=8,pointRadius=.1;
const pair=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function node(a,b,t){
 const p=pair(a,b,t);return {...p,px:p.x,py:p.y}
}
// Dash.ExitAbility realigns the rope to the new player position, clearing
// its Verlet history. Keeping the old points would add the dash a second time.
export function resetLineAfterDash(b){
 const h=b.hook;if(!h?.nodes)return;
 const last=h.nodes.length-1;
 for(let i=0;i<=last;i++)h.nodes[i]=node(b,h,i/last)
}
export function releaseLine(b){
 const h=b.hook;if(!h)return;
 if(b.loadout?.[h.slot]===33){
  b.slotCooldowns??=[0,0,0];
  b.slotCooldowns[h.slot]=ABILITIES[33][1]
 }
 b.hook=null
}
export function lineSnapshot(h){
 if(!h)return null;
 return {x:h.x,y:h.y,slot:h.slot,angle:h.angle,flight:h.flight,
  path:h.nodes?.slice(1,-1).map(({x,y})=>[Math.round(x*8)/8,Math.round(y*8)/8])}
}
function stretch(a,b,rest,amount){
 const d=dist(a,b);if(d<1e-7)return;
 const k=(d-rest)/d,dx=(b.x-a.x)*k,dy=(b.y-a.y)*k;
 a.x+=dx*amount;a.y+=dy*amount;b.x-=dx*(1-amount);b.y-=dy*(1-amount)
}
function clearGround(p,platforms,r){
 for(const island of platforms){
  if(!live(island)||roundedGap(island,r,p.x,p.y)>=0)continue;
  const q=roundedNearest(island,r,p.x,p.y);
  p.x=q.x;p.y=q.y
 }
}
function recoil(a,dx,dy){
 if(a.grounded&&dx*a.nx+dy*a.ny>0)launch(a,a.vx+dx,a.vy+dy);
 else{
  a.externalVx=(a.externalVx||0)+dx;a.externalVy=(a.externalVy||0)+dy;
  a.vx=(a.vx||0)+dx;a.vy=(a.vy||0)+dy
 }
}
export function simulateLine(w,b,h,target,reel,dt){
 const u=w.map.scale,d=dist(b,h),wall=h.wall!=null?w.map.platforms[h.wall]:null;
 if(d<.388*u||d>(h.length||d)+100*u){releaseLine(b);return}
 if(!h.nodes){
  const count=clamp(Math.ceil(d/u)+1,initialPoints,84);
  h.nodes=Array.from({length:count},(_,i)=>node(b,h,i/(count-1)));
  h.spacing=Math.min(u,d/(count-1));
 }
 const chain=h.nodes;
 if(reel){
  h.spacing=Math.max(.1*u,h.spacing-.4*u*60*dt/chain.length);
  if(h.spacing<.3*u){
   if(chain.length<=minSegments){releaseLine(b);return}
   chain.splice(-2,1)
  }
 }
 h.length=(chain.length-1)*h.spacing;
 const last=chain.length-1,gravity=2*dt*u*(w.map.biome===2?.5:1);
 const a=chain[0],end=chain[last];
 a.x=b.x;a.y=b.y;end.x=h.x;end.y=h.y;
 for(let i=1;i<last;i++){
  const p=chain[i],x=p.x,y=p.y;
  p.x=2*x-p.px;p.y=2*y-p.py+gravity;
  p.px=x;p.py=y
 }
 const r=pointRadius*u;
 for(let j=0;j<iterations;j++){
  for(let i=0;i<last;i++)stretch(chain[i],chain[i+1],h.spacing,i===0?0:i===last-1?1:.5);
  if(j===2||j===iterations-1)for(let i=1;i<last;i++)clearGround(chain[i],w.map.platforms,r)
 }
 // Pull along the first and last free spans, including bends over an edge.
 // A slack rope must not add energy or cancel tangential swing velocity.
 let distance=0;
 for(let i=0;i<last;i++)distance+=dist(chain[i],chain[i+1]);
 const excess=distance-h.length;
 if(excess>100*u){releaseLine(b);return}
 if(excess<.005*u)return;
 const v=norm(chain[1].x-a.x,chain[1].y-a.y);
 const z=norm(chain[last-1].x-end.x,chain[last-1].y-end.y);
 const other=wall||target;
 const closing=b.vx*v.x+b.vy*v.y+(other?.vx||0)*z.x+(other?.vy||0)*z.y;
 const impulse=clamp(excess*22-closing,0,55*u)*Math.min(1,dt*18);
 if(impulse<.01)return;
 recoil(b,v.x*impulse,v.y*impulse);
 if(wall){
  const force=impulse/Math.max(1,wall.mass);
  wall.vx+=z.x*force;wall.vy+=z.y*force;
  const lever=norm(h.x-wall.x,h.y-wall.y);
  wall.omega+=(lever.x*z.y-lever.y*z.x)*impulse/(u*wall.inertia)
 }else if(target){
  if(h.player!=null)recoil(target,z.x*impulse*.5,z.y*impulse*.5);
  else{target.vx+=z.x*impulse;target.vy+=z.y*impulse}
 }
}

