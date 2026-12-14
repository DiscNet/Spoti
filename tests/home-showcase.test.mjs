import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clampSplit,splitStep,createSplitMotion} from '../home-showcase.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('homepage has a single landscape comparison with aligned image layers and native range',()=>{
 const h=read('home.html'),c=read('home-showcase.css'),js=read('home-showcase.js');
 assert.ok(h.includes('id="showcase-stage"')&&h.includes('id="showcase-original"')&&h.includes('id="showcase-result"'));
 assert.match(h,/<input type="range" id="showcase-range" min="0" max="100" value="50"/);
 assert.ok(c.includes('aspect-ratio:16/9')&&c.includes('clip-path:inset(0 calc(100% - var(--split)) 0 0)'));
 assert.ok(js.includes("range.addEventListener('input',sync)")&&js.includes('aria-valuetext'));
 assert.ok(js.includes('/assets/showcase/compare-before.webp')&&js.includes('/assets/showcase/compare-after.webp'));
 for(const p of ['compare-before.webp','compare-after.webp']){const data=readFileSync(new URL('../assets/showcase/'+p,import.meta.url));assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');assert.ok(data.length>100000)}
 assert.ok(js.includes('requestAnimationFrame(')&&!js.includes('createImageBitmap('));
 assert.ok(js.includes("m.kind!=='browser-capture'"));
 assert.ok(!read('index.html').includes('home-showcase.js'));
});

test('comparison has a smaller visible handle without reducing touch area',()=>{const c=read('home-showcase.css');assert.match(c,/\.showcase-divider>span\{[^}]*width:32px;height:32px/);assert.ok(c.includes('.showcase-divider>span{width:28px;height:28px}'));assert.match(c,/\.showcase-stage input\{[^}]*width:100%;height:100%/);assert.ok(c.includes('touch-action:pan-y'))});
test('split converges smoothly at different refresh rates with no overshoot',()=>{assert.equal(clampSplit(-9),0);assert.equal(clampSplit(109),100);for(const dt of [8.33,16.67,33.33]){let x=20;for(let i=0;i<100;i++){const n=splitStep(x,80,dt);assert.ok(n>=x&&n<=80);x=n}assert.equal(x,80);assert.ok(splitStep(80,20,dt)<80)}});
test('one animation frame updates both layers, honors reduced motion, and stops when settled',()=>{const events={},frames=new Map();let id=0,now=0,split='';const media={matches:false,addEventListener(k,f){this.change=f}};const win={matchMedia:()=>media,requestAnimationFrame(f){frames.set(++id,f);return id},cancelAnimationFrame(id){frames.delete(id)},addEventListener(k,f){events[k]=f}};const doc={hidden:false,addEventListener(k,f){events[k]=f}};const range={value:'50',addEventListener(k,f){events[k]=f},setAttribute(k,v){this[k]=v}};const stage={style:{setProperty(k,v){assert.equal(k,'--split');split=v}}};createSplitMotion(stage,range,win,doc);assert.equal(split,'50%');range.value='90';events.input();range.value='80';events.input();assert.equal(frames.size,1);assert.equal(split,'50%');const step=()=>{const e=frames.entries().next().value;if(e){frames.delete(e[0]);now+=16.7;e[1](now)}};step();assert.ok(parseFloat(split)>50&&parseFloat(split)<80);for(let i=0;i<40;i++)step();assert.equal(split,'80%');assert.equal(frames.size,0);assert.equal(range['aria-valuetext'],'80% original, 20% resultado');range.value='10';events.input();media.matches=true;media.change();assert.equal(split,'10%');assert.equal(frames.size,0);range.value='100';events.input();assert.equal(split,'100%');assert.equal(frames.size,0)});
