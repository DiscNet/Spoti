import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {EFFECTS,mountHomeEffects} from '../home-effects.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('independent effects preserve the homepage entrance and scroll assets',()=>{const h=read('home.html'),c=read('home-effects.css');for(const name of ['home-motion.js','home-scroll.js','home-effects.js','home-effects.css'])assert.ok(h.includes('/'+name+'?v='));assert.ok(!read('index.html').includes('/home-effects.js'));assert.equal(new Set(EFFECTS.map(x=>x[1])).size,7);for(const effect of ['vimo-wave-bloom','vimo-photo-front','vimo-film-scan','vimo-glass-refraction','vimo-logo-iris','vimo-image-shutter','vimo-light-pass'])assert.ok(c.includes('@keyframes '+effect));assert.ok(c.includes('prefers-reduced-motion:reduce'));assert.doesNotMatch(c,/animation[^;{}]*infinite/);assert.doesNotMatch(c,/\.showcase-stage|#showcase-range|#showcase-original/)});
test('illustration effects start once at meaningful visibility and respect reduced motion',()=>{let callback,observed=new Set();const el={dataset:{}},ev={},media={matches:false,addEventListener(k,f){this.change=f}};const win={matchMedia:()=>media,IntersectionObserver:class{constructor(fn,options){callback=fn;assert.deepEqual(options.threshold,[.25])}observe(el){observed.add(el)}unobserve(el){observed.delete(el)}disconnect(){observed.clear()}},addEventListener(k,f){ev[k]=f}};const doc={body:{matches:()=>true},querySelectorAll:s=>s==='.feature-audio'?[el]:[],hidden:false,addEventListener(k,f){ev[k]=f}};mountHomeEffects(win,doc);assert.ok(observed.has(el));callback([{target:el,isIntersecting:true,intersectionRatio:.1}]);assert.equal(el.dataset.homeFx,undefined);callback([{target:el,isIntersecting:true,intersectionRatio:.4}]);assert.equal(el.dataset.homeFx,'wave');assert.ok(!observed.has(el));media.matches=true;media.change();assert.equal(el.dataset.homeFx,undefined);media.matches=false;media.change();assert.ok(!observed.has(el));callback([{target:el,isIntersecting:true,intersectionRatio:.4}]);assert.equal(el.dataset.homeFx,undefined)});

import {mountHomePolish} from '../home-polish.js';
test('spotlights coalesce moves, ignore touch and clear on scrolling or motion preference changes',()=>{
 const listeners={}, events={}, pending=new Map(), media={matches:true,addEventListener(_,fn){this.change=fn}};
 let reads=0, frame=0, light;
 const card={
  dataset:{},append(el){light=el},
  addEventListener(k,fn){listeners[k]=fn},removeEventListener(k){delete listeners[k]},
  getBoundingClientRect(){reads++;return {left:15,top:20}}
 };
 const win={
  matchMedia:()=>media,addEventListener(k,fn){events[k]=fn},
  requestAnimationFrame(fn){pending.set(++frame,fn);return frame},
  cancelAnimationFrame(n){pending.delete(n)}
 };
 const doc={
  body:{matches:()=>true},querySelectorAll:()=>[card],querySelector:()=>null,addEventListener(){},
  createElement:()=>({style:{},setAttribute(){},remove(){light=null},
   classList:{add(){light.visible=true},remove(){light.visible=false}}})
 };
 mountHomePolish(win,doc);
 const move=(x,pointerType='mouse')=>listeners.pointermove({currentTarget:card,pointerType,clientX:x,clientY:70});
 move(15,'touch');
 assert.equal(pending.size,0);
 move(88);move(200);move(215);
 assert.equal(pending.size,1);
 assert.equal(reads,0);
 pending.get(frame)();pending.clear();
 assert.equal(reads,1);
 assert.equal(light.style.transform,'translate3d(200px,50px,0)');
 assert.equal(light.visible,true);
 move(40);events.scroll();
 assert.equal(pending.size,0);
 assert.equal(light.visible,false);
 card.dataset.motion='paused';move(64);
 assert.equal(pending.size,0);
 media.matches=false;media.change();
 assert.equal(light,null);
 assert.equal(listeners.pointermove,undefined);
});
