// SlimeController.OnCollide, Bite → Chew → Swallow. Targets are referenced
// by seat or live clone ID, never by object references in online snapshots.
import {tangible,dist,clamp} from './interactions.js';
import {abilityInProgress} from './ability-slots.js?v=7';
import {roundedNearest} from './rounded-rect.js?v=1';
import {CLIPS} from './clips.js';

const length=k=>CLIPS['hero.'+k].reduce((total,frame)=>total+frame[1],0);
const bite=length('bite'),chew=bite+length('chew'),finish=chew+length('swallow');
const sizeGap=Math.fround(.68),overlapPush=Math.fround(.005)*35;
const immune=(w,b)=>!tangible(b)||b.reviving>0||b.action?.id===2||b.dash||w.sheltered(b)||w.spawning?.(b);
const sameGroup=(w,a,b)=>w.group?w.group(a)===w.group(b):a.team?.id!=null&&a.team.id===b.team?.id;
export function resizeSlime(w,b,newScale){
 const old=b.sizeFactor||1,next=clamp(newScale,Math.fround(.3),3);
 const ratio=next/old;
 b.sizeFactor=next;b.r*=ratio;
 if(b.action?.id===2)b.action.original*=ratio;
 if(b.grounded){
  const p=w.map.platforms[b.platformId];
  if(p&&!p.swallowed&&!p.phased){
   const q=roundedNearest(p,b.r,b.x,b.y);
   Object.assign(b,{x:q.x,y:q.y,nx:q.nx,ny:q.ny,surfaceU:q.u})
  }
 }
}
function softContact(a,b,d,scale){
 if(d>=a.r||a.type==='clone')return;
 // A tiny external impulse only on deep overlap. Walking past a player
 // never treats that player as a wall or a sticky surface.
 const sign=a.seat<b.seat?1:-1;
 const x=d?(a.x-b.x)/d:sign*.1*(a.ny??-1);
 const y=d?(a.y-b.y)/d:-sign*.1*(a.nx||0);
 a.externalVx=(a.externalVx||0)+x*overlapPush*scale;
 a.externalVy=(a.externalVy||0)+y*overlapPush*scale
}
export function slimeContacts(w,frozen){
 const players=w.players.filter(p=>!immune(w,p));
 const clones=w.state.items.filter(p=>p.type==='clone'&&tangible(p));
 for(const a of players){
  if(frozen(w,a)||a.ragdoll||a.magnetOwner!=null)continue;
  for(const b of [...players,...clones]){
   if(a.seat===b.seat)continue;
   const d=dist(a,b);if(d>a.r+b.r)continue;
   softContact(a,b,d,w.map.scale);
   if(!a.grounded||a.bite||abilityInProgress(a)||a.action||(a.sizeFactor||1)-(b.sizeFactor||1)<sizeGap)continue;
   const owner=b.type==='clone'?w.players.find(o=>o.seat===b.seat):b;
   if(!owner||sameGroup(w,a,owner))continue;
   a.bite={seat:b.seat,clone:b.type==='clone'?b.id:null,stage:'bite',tick:0,clock:0};
   const dot=-(a.ny??-1)*(b.x-a.x)+(a.nx||0)*(b.y-a.y);
   if(dot)a.facing=Math.sign(dot);
   a.hiddenTime=0;a.surfaceSpeed=0;a.selfVx=a.selfVy=0;
   a.vx=a.externalVx||0;a.vy=a.externalVy||0;
   w.sound('bite')
  }
 }
}
export function tickBite(w,a,dt){
 const s=a.bite;if(!s)return false;
 if(!a.grounded||a.ragdoll||!tangible(a)){a.bite=null;return false}
 const old=s.tick;
 s.tick+=60*dt;
 if(old<bite&&s.tick>=bite){
  const target=s.clone==null?w.players.find(b=>b.seat===s.seat):w.state.items.find(p=>p.id===s.clone);
  if(target&&!immune(w,target)){
   if(s.clone==null)w.eliminate(target,false,'bite');else target.gone=true
  }
  s.stage='chew'
 }
 if(old<chew&&s.tick>=chew){s.stage='swallow';w.sound('swallow')}
 if(s.tick>chew){
  const frames=Math.min(s.tick,finish)-Math.max(old,chew);
  resizeSlime(w,a,(a.sizeFactor||1)+Math.fround(.01)*frames);
 }
 s.clock=(s.tick-(s.tick>=chew?chew:s.tick>=bite?bite:0))/60;
 if(s.tick>=finish)a.bite=null;
 return true
}
