import {SHAPES,TEXTURES,SCENES} from './scenes.js';
import {surfaceIndex} from './surface-data.js';
import {preparePlatform} from './platform-physics.js?v=9';
import {roundedNearest,roundedGap} from './rounded-rect.js?v=1';

export const BIOMES=['Ilhas','Gelo','Espaço'];
export const ARENAS=SCENES.map(([group,name,biome,water,starts,parts],i)=>({
  id:'level'+(i+6),group,name,biome,water,starts,parts,
  title:BIOMES[biome]+' · '+String(i+1).padStart(2,'0')
}));
export const findArena=id=>ARENAS.find(a=>a.id===id)??ARENAS[0];

export const nextArena=id=>ARENAS[(ARENAS.indexOf(findArena(id))+1)%ARENAS.length];

export function buildArena(id,w,h){
 const scene=findArena(id);
 const scale=Math.min(w*9/960,h/60),ox=w/2,oy=h/2+8*scale;
 const map={id:scene.id,biome:scene.biome,width:w,height:h,scale,ox,oy,intro:0,
   water:scene.biome===2?h+6*scale:oy-scene.water*scale,gravity:1,playerGravity:scene.biome===2?.5:1,
   starts:scene.starts.map(([x,y])=>({x:ox+x*scale,y:oy-y*scale})),baseCount:scene.parts.length};
 map.platforms=scene.parts.map(([type,x,y,angle],id)=>{
   const [texture,hx,hy,radius,mass,inertia]=SHAPES[type];
   const p={id,texture,profile:surfaceIndex(Number(scene.id.slice(5)),id),x:ox+x*scale,y:oy-y*scale,angle:-angle,half:hx*scale,halfY:hy<=.01?0:hy*scale,
     rad:radius*scale,baseMass:mass,baseInertia:inertia,worldUnit:scale};
   return preparePlatform(p,map,w,h);
 });
 return map;
}

// Choose a spawn contact in final world space before the entrance animation.
// Reject submerged edges and gaps that cannot hold the complete player.
export function spawnContact(map,seat,r,live=false,blocked=()=>false){
 const near=map.starts[seat]||map.starts[0];
 const occupied=[];
 if(!live)for(let i=0;i<seat;i++){
  const q=spawnContact(map,i,r);if(q)occupied.push(q)
 }
 const poses=map.platforms.filter(p=>!p.swallowed&&!p.phased).map(p=>live?p:{...p,x:p.homeX,y:p.homeY,angle:p.homeAngle});
 let best=null;
 for(const p of poses){
   const samples=[near,{x:p.x,y:p.y-2*(p.half+p.rad+(p.halfY||0))}];
   for(let i=0;i<12;i++){
     const a=i*Math.PI/6,R=(p.half+p.rad+(p.halfY||0)+r)*2;
     samples.push({x:p.x+Math.cos(a)*R,y:p.y+Math.sin(a)*R});
   }
   for(const pt of samples){
     const q=roundedNearest(p,r,pt.x,pt.y);
     if(occupied.some(first=>Math.hypot(q.x-first.x,q.y-first.y)<r*4))continue;
     if(q.y+r>=map.water||q.y<r||q.x<r||q.x>map.width-r||blocked(q))continue;
     const score=Math.hypot(q.x-near.x,q.y-near.y)+(.5+.5*q.ny)*r;
     if(best&&score>=best.score)continue;
     if(poses.some(other=>other!==p&&roundedGap(other,r,q.x,q.y)<-.001))continue;
     best={id:p.id,score,u:q.u,x:q.x,y:q.y};
   }
 }
 return best;
}

let atlas;
export function loadTerrain(){
 if(!atlas){atlas=new Image();atlas.src=new URL('./terrain.webp',import.meta.url).href}
 return atlas;
}
function tile(g,key,x,y,w,h){
 const box=TEXTURES[key];
 if(!box||!atlas?.naturalWidth)return false;
 g.drawImage(atlas,...box,x,y,w,h);return true
}
export function terrain(g,p){
 const a=p.half+p.rad,b=(p.halfY||0)+p.rad;
 g.save();g.translate(p.x,p.y);g.rotate(p.angle);
 if(!tile(g,p.texture,-a,-b,2*a,2*b)){
  g.fillStyle='#94745b';g.beginPath();g.roundRect(-a,-b,2*a,2*b,p.rad);g.fill();
  g.strokeStyle='#7bc141';g.lineWidth=p.rad*.13;g.stroke();
 }
 g.restore();
}
export function sceneSky(g,map,t,sky){
 const {width:w,height:h,biome,scale:u,oy}=map;
 const grad=g.createLinearGradient(0,0,0,h);
 const stops=[['#75c5ed','#dcf6ff'],['#091444','#3572b3','#62e9ed'],['#100c2a','#262047','#745881']][biome];
 stops.forEach((c,i)=>grad.addColorStop(i/(stops.length-1),c));
 g.fillStyle=grad;g.fillRect(0,0,w,h);
 if(biome===0){
   if(sky){const s=Math.max(w/sky.width,map.water/sky.height);g.drawImage(sky,(w-sky.width*s)/2,(map.water-sky.height*s)/2,sky.width*s,sky.height*s)}
   return;
 }
 g.save();g.globalCompositeOperation='screen';g.globalAlpha=.88;
 tile(g,'39.9',0,0,w,h);
 if(biome===1){
   for(let k=0;k<4;k++){
    const y=oy-u*(20+k*3)+Math.sin(t+k)*u*2;
    const light=g.createLinearGradient(0,y-u*6,0,y+u*4);
    light.addColorStop(0,'#4cffff00');light.addColorStop(.76,k%2?'#24ffcd50':'#678eff60');light.addColorStop(1,'#38ddff00');
    g.fillStyle=light;g.beginPath();g.moveTo(0,0);g.lineTo(0,y+u*5);
    g.bezierCurveTo(w*.32,y-u*10,w*.65,y+u*8,w,y-u*4);g.lineTo(w,0);g.fill();
   }
 }
 g.restore();
 if(biome===2){tile(g,'39.12',w*.5-60*u,oy+12*u,120*u,29*u)}
 else{
  tile(g,'27.14',w*.5-58*u,map.water-15*u,60*u,16.6*u);
  tile(g,'27.21',w*.5-2*u,map.water-13.7*u,60*u,15*u);
 }
}
export function bindArenas(select,canEdit){
 const opener=document.getElementById('arena-picker'),dlg=document.getElementById('scene-dialog');
 const list=document.getElementById('scene-list'),filters=document.getElementById('scene-filters');
 let current=ARENAS[0],filter=-1;
 const visible=()=>ARENAS.filter(a=>filter<0||a.biome===filter);
 function render(){
   const rows=visible().map(a=>{
    const button=document.createElement('button'),preview=document.createElement('canvas');
    button.type='button';button.dataset.level=a.id;button.setAttribute('aria-pressed',String(a===current));
    preview.width=288;preview.height=162;preview.setAttribute('aria-hidden','true');
    const g=preview.getContext('2d'),m=buildArena(a.id,288,162);
    sceneSky(g,m,0,window.jellyMapTextures?.sky);
    for(const p of m.platforms)terrain(g,{...p,x:p.homeX,y:p.homeY});
    if(m.biome!==2){g.fillStyle='#2488c2cd';g.fillRect(0,m.water,288,162-m.water)}
    const title=document.createElement('span');title.textContent=a.title;
    const kind=document.createElement('small');kind.textContent=a.group==='2v2'?'Equipes':a.group;
    title.append(kind);button.append(preview,title);return button
   });
   list.replaceChildren(...rows);
   for(const b of filters.querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.value)===filter));
   list.scrollTop=0;
 }
 function update(id){
  current=findArena(id);opener.textContent=current.title+' ▾';opener.disabled=!canEdit();
  opener.setAttribute('aria-label','Mapa · '+current.title);
 }
 function choose(a){if(!canEdit())return;dlg.close();select(a.id);update(a.id)}
 opener.onclick=()=>{
  if(!canEdit())return;filter=-1;render();dlg.showModal();
  list.querySelector('[aria-pressed=true]')?.focus();
 };
 list.onclick=e=>{const b=e.target.closest('button[data-level]');if(b)choose(findArena(b.dataset.level))};
 filters.onclick=e=>{const b=e.target.closest('button');if(b){filter=Number(b.value);render()}};
 document.getElementById('scene-random').onclick=()=>{const v=visible().filter(a=>a!==current);choose(v[Math.floor(Math.random()*v.length)])};
 document.getElementById('scene-close').onclick=()=>dlg.close();
 dlg.addEventListener('keydown',e=>{e.stopPropagation();if(!e.key.startsWith('Arrow'))return;
  const all=[...list.children],i=all.indexOf(document.activeElement);if(i<0)return;
  const cols=getComputedStyle(list).gridTemplateColumns.split(' ').length;
  const next=i+({ArrowLeft:-1,ArrowRight:1,ArrowDown:cols,ArrowUp:-cols}[e.key]||0);
  if(all[next]){e.preventDefault();all[next].focus()}
 });
 const art=loadTerrain();art.addEventListener('load',()=>{if(dlg.open)render()});
 update(current.id);return update;
}
