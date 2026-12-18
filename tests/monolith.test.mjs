import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as geometry from '../assets/monolith-geometry.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const {createMonolithFaces,projectFaces,REST_POSE,shadeFace}=geometry;

test('the sculpture is three closed volumetric waves with real gaps and machined bevels',()=>{
 const faces=createMonolithFaces(),edges=new Map();
 assert.equal(faces.length,402);
 assert.deepEqual([...new Set(faces.map(f=>f.material))].sort(),[0,1,2,3,4]);
 for(const {vertices,normal} of faces){
  assert.ok(Math.abs(Math.hypot(...normal)-1)<1e-9);
  for(let i=0;i<vertices.length;i++){
   const id=[vertices[i].join(','),vertices[(i+1)%vertices.length].join(',')].sort().join('|');
   edges.set(id,(edges.get(id)||0)+1);
  }
 }
 assert.ok([...edges.values()].every(n=>n===2));
 const depth=faces.flatMap(f=>f.vertices.map(p=>p[2]));
 assert.ok(Math.max(...depth)-Math.min(...depth)>.6);
 // At center X, a frontal ray through each real gap must miss every face.
 const front=projectFaces(faces,{x:0,y:0,z:0},600,400);
 const contains=(p,poly)=>poly.reduce((inside,a,i)=>{
  const b=poly[(i+1)%poly.length];
  return ((a[1]>p[1])!==(b[1]>p[1]))&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]?!inside:inside;
 },false);
 const x=300;
 const samples=Array.from({length:280},(_,i)=>60+i).map(y=>front.some(f=>contains([x,y],f.points)));
 const runs=samples.filter((hit,i)=>hit&&!samples[i-1]);
 assert.equal(runs.length,3);
});
test('all permitted rotations fit desktop and mobile viewports; a flat face stays seamless',()=>{
 const faces=createMonolithFaces();
 for(const [w,h] of [[600,400],[300,200],[220,147]]){
  for(let yaw=-Math.PI;yaw<=Math.PI;yaw+=.23)for(const pitch of [-.46,REST_POSE.x,.30]){
   const projected=projectFaces(faces,{x:pitch,y:yaw,z:REST_POSE.z},w,h);
   assert.ok(projected.length);
   assert.ok(projected.every(f=>f.points.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>0&&x<w&&y>0&&y<h)));
  }
 }
 const fronts=projectFaces(faces,REST_POSE,600,400).filter(f=>f.material===0);
 assert.ok(fronts.length>3);
 assert.ok(fronts.every(f=>JSON.stringify(shadeFace(f))===JSON.stringify(shadeFace(fronts[0]))));
});
test('new hero loads genuine mesh code only and leaves player album art functional',()=>{
 const html=read('index.html'),code=read('assets/monolith.js'),spoti=read('spoti.js');
 assert.match(html,/class="art monolith-art"/);
 assert.match(html,/\/assets\/monolith\.js\?v=[1-9]\d*/);
 assert.match(html,/\/monolith\.css\?v=2/);
 assert.doesNotMatch(html,/turntable-(?:base|arm)\.webp|class="vinyl"|deck-track-cover/);
 assert.doesNotMatch(spoti,/deck-track-cover/);
 assert.match(spoti,/el\('track-cover'\)\.addEventListener\('load'/);
 assert.match(code,/new THREE\.BufferGeometry/);
 assert.match(code,/new THREE\.WebGLRenderer/);
 assert.match(code,/MeshStandardMaterial/);
 assert.match(code,/geometry\.addGroup/);
 assert.match(code,/projectFaces\(faces,pose,w,h\)/);
 assert.match(code,/webglcontextlost/);
 assert.match(code,/if\(!context\)\{attempted=true;return\}/);
 assert.match(code,/compound path/);
 assert.match(code,/monolith-geometry\.js/);
});
function boot(){
 const events={},artEvents={},playerEvents={},winEvents={};
 const frames=new Map(),media={matches:false,addEventListener(_,fn){this.change=fn}};
 let observer,id=0,draws=0;
 const ctx={clearRect(){draws++},createLinearGradient(){return{addColorStop(){}}},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){}};
 const preview={getContext:()=>ctx};
 const art={dataset:{},clientWidth:600,clientHeight:400,querySelector:()=>preview,toggleAttribute(){},
  getBoundingClientRect:()=>({width:600,height:400,left:0,top:0}),setPointerCapture(){},
  addEventListener(n,fn){artEvents[n]=fn}};
 const player={paused:true,ended:false,error:null,addEventListener(n,fn){playerEvents[n]=fn}};
 const root={dataset:{motion:'playing'}};
 const doc={documentElement:root,readyState:'complete',hidden:false,querySelector:()=>art,getElementById:n=>n==='player'?player:null,
  addEventListener(n,fn){(events[n]??=[]).push(fn)}};
 const win={addEventListener(n,fn){winEvents[n]=fn}};
 const script=read('assets/monolith.js').replace(/^import[^\n]+\n/,'').replace('export function mountMonolith','function mountMonolith');
 runInNewContext(script,{
  ...geometry,document:doc,window:win,navigator:{connection:{saveData:true}},devicePixelRatio:1,
  matchMedia:q=>q.includes('reduced')?media:{matches:false,addEventListener(){}},
  IntersectionObserver:class{constructor(fn){observer=fn}observe(){}disconnect(){}},
  ResizeObserver:class{observe(){}disconnect(){}},
  requestAnimationFrame(fn){frames.set(++id,fn);return id},cancelAnimationFrame(n){frames.delete(n)}
 });
 function tick(t){const next=[...frames.values()];frames.clear();next.forEach(fn=>fn(t))}
 return {root,doc,art,artEvents,player,playerEvents,events,frames,media,tick,show:b=>observer([{isIntersecting:b}]),draws:()=>draws};
}
test('the fallback renders at rest, moves only on interaction or playback, and stops offscreen or reduced',()=>{
 const f=boot();f.show(true);
 assert.equal(f.art.dataset.renderer,'software');
 assert.ok(f.draws()>0);assert.equal(f.frames.size,0);
 f.player.paused=false;f.playerEvents.playing();assert.equal(f.frames.size,1);
 f.tick(16);assert.equal(f.frames.size,1);
 f.show(false);assert.equal(f.frames.size,0);
 f.show(true);assert.equal(f.frames.size,1);
 f.media.matches=true;f.media.change();assert.equal(f.frames.size,0);
 f.media.matches=false;f.media.change();assert.equal(f.frames.size,1);
 f.root.dataset.motion='paused';f.events['spoti:motion'][0]();assert.equal(f.frames.size,0);
});
