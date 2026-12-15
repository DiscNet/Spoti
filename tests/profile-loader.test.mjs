import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const originalPaths=[...read('perfil.html').matchAll(/<path data-profile-wave[^>]* d="([^"]+)"/g)].map(m=>m[1]);
function fixture({reduced=false,hidden=false,motionMode='full'}={}){
 const frames=new Map(),observers=[],listeners={},winListeners={};let id=0,clock=0;
 const element=(attrs={})=>({attrs:{...attrs},getAttribute(k){return this.attrs[k]??null},setAttribute(k,v){this.attrs[k]=String(v)},removeAttribute(k){delete this.attrs[k]}});
 const paths=originalPaths.map(d=>Object.assign(element({d}),{parentElement:element()}));
 const root={dataset:{},clientWidth:412,clientHeight:800};
 const media={matches:reduced,addEventListener(_,fn){this.change=fn}};
 const loader={dataset:{stage:'session'},hidden:false,querySelector:()=>({getBoundingClientRect:()=>({width:170,left:121,top:290})}),querySelectorAll:()=>paths};
 const document={body:{dataset:{motion:motionMode}},documentElement:root,hidden,getElementById:()=>loader,addEventListener(k,fn){listeners[k]=fn}};
 const window={addEventListener(k,fn){winListeners[k]=fn}};
 vm.runInNewContext(read('profile-loader.js'),{document,window,matchMedia:()=>media,requestAnimationFrame(fn){frames.set(++id,fn);return id},cancelAnimationFrame(id){frames.delete(id)},MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}},innerWidth:412,innerHeight:800});
 function step(ms=16){clock+=ms;const current=[...frames.values()];frames.clear();current.forEach(fn=>fn(clock));}
 function advance(ms){for(let i=0;i<Math.ceil(ms/16);i++)step()}
 function positions(){return paths.map(p=>{const m=p.parentElement.getAttribute('transform')?.match(/^translate\(([-\d.]+) ([-\d.]+)\)/);return m?[Number(m[1]),Number(m[2])]:[0,0]})}
 function opacities(){return paths.map(p=>Number(p.parentElement.getAttribute('opacity')))}
 return {paths,loader,document,window,media,frames,observers,listeners,step,advance,positions,opacities};
}
test('waves start in separate screen regions and fade in independently',()=>{
 const f=fixture();assert.equal(originalPaths.length,3);
 const p=f.positions();assert.ok(p[0][0]<0&&p[0][1]<0);assert.ok(p[1][0]>0);assert.ok(p[2][1]>0);
 assert.deepEqual(f.opacities(),[0,0,0]);f.advance(96);assert.ok(f.opacities()[0]>0);assert.equal(f.opacities()[1],0);assert.equal(f.opacities()[2],0);
 f.advance(144);assert.ok(f.opacities()[1]>0);assert.equal(f.opacities()[2],0);
});
test('continuous trajectory converges exactly to original geometry before gentle idle',async()=>{
 const f=fixture({motionMode:'subtle'});let completed=false;const done=f.window.VimoProfileLoader.whenAssembled().then(()=>{completed=true});
 let last=f.positions();for(let i=0;i<106;i++){f.step();const next=f.positions();for(let j=0;j<3;j++){assert.ok(Math.hypot(next[j][0]-last[j][0],next[j][1]-last[j][1])<60);assert.ok(!/NaN|Infinity/.test(f.paths[j].getAttribute('d')))}last=next;}
 await done;assert.equal(completed,true);assert.deepEqual(f.positions(),[[0,0],[0,0],[0,0]]);assert.deepEqual(f.paths.map(p=>p.getAttribute('d')),originalPaths);assert.equal(f.frames.size,0);
});
test('long frame gaps do not jump the trajectory; tab visibility preserves pose',()=>{
 const f=fixture();f.advance(320);const p=f.positions();f.step(900);const q=f.positions();assert.ok(q.every((v,i)=>Math.hypot(v[0]-p[i][0],v[1]-p[i][1])<160));f.document.hidden=true;f.listeners.visibilitychange();assert.equal(f.frames.size,0);f.step(4000);assert.deepEqual(f.positions(),q);f.document.hidden=false;f.listeners.visibilitychange();f.step();assert.deepEqual(f.positions(),q);
});
test('reduced motion and loader removal restore the mark without a running loop',async()=>{
 const f=fixture();f.advance(350);f.media.matches=true;f.media.change();assert.equal(f.frames.size,0);assert.deepEqual(f.paths.map(p=>p.getAttribute('d')),originalPaths);await f.window.VimoProfileLoader.whenAssembled();f.media.matches=false;f.media.change();f.step();assert.deepEqual(f.positions(),[[0,0],[0,0],[0,0]]);
 f.loader.hidden=true;f.observers[0]();assert.equal(f.frames.size,0);const initial=fixture({reduced:true});assert.equal(initial.frames.size,0);assert.deepEqual(initial.opacities(),[1,1,1]);
});

test('organic flex expands smooth SVG handles and preserves the original mark',()=>{
 const f=fixture();f.advance(650);
 for(const p of f.paths){const d=p.getAttribute('d');assert.ok(d.includes('C '));assert.ok(!/[QS]|NaN|Infinity/.test(d));assert.ok(d.endsWith('Z'));}
 f.advance(2300);for(const p of f.paths){const d=p.getAttribute('d');assert.ok(d.includes('C '));assert.ok(!/NaN|Infinity/.test(d));}
 f.loader.hidden=true;f.observers[0]();assert.deepEqual(f.paths.map(p=>p.getAttribute('d')),originalPaths);
});
test('ribbons have a shared low-amplitude deformation after assembly',()=>{
 const source=read('profile-loader.js');
 // Extract the pure field itself for a direct geometry regression.
 const fn=source.slice(source.indexOf('  function waveField('),source.indexOf('  function shape('));
 const field=vm.runInNewContext('('+fn.trim()+')');
 for(const x of [28,100,224,350,422])for(const t of [0,.6,1.8,3.6]){
   const a=field(x,0,t,0,1,0),b=field(x,1,t,0,1,1),c=field(x,2,t,0,1,2);
   assert.deepEqual(a,b);assert.deepEqual(b,c);assert.ok(Math.abs(a[1])<14);assert.ok(Math.abs(a[0])<2);
 }
});
