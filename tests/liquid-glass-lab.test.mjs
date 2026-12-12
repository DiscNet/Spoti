import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('liquid-glass-lab.js'),site=read('liquid-glass.js'),gpu=read('liquid-glass-optical-gpu.js'),html=read('index.html');
test('lab uses exact navigation math and shader with optional radius',()=>{
 const part=s=>s.slice(s.indexOf('  const V7='),s.indexOf('  // Five weighted spectral samples'));
 assert.equal(part(app),part(site));new vm.Script(app);new vm.Script(gpu);
 assert.ok(gpu.includes('radius??Math.min(w,h)/2'));
 assert.ok(app.includes('window.VimoGlassOptimized?.draw'));
 assert.ok(app.includes('cpuDraw(W,H,left,top,w,h,r)'));
});
test('utility tab, self-contained export and demand-driven painting',()=>{
 assert.match(html,/id="tab-liquid-glass-lab"[^>]+data-category="utilities"/);
 assert.match(html,/id="panel-liquid-glass-lab"[^>]+hidden/);
 assert.ok(app.includes('clone.outerHTML'));
 assert.ok(app.includes('navigator.clipboard.writeText(value)'));
 assert.ok(app.includes('if(!frame&&visible())'));
 assert.ok(!app.includes('setInterval('));
});

test('Aurora consists of filled organic gradients without geometric linework',()=>{
 const bg=app.slice(app.indexOf('function backgroundScene'),app.indexOf('function geometryFor'));
 assert.ok(bg.includes('context.bezierCurveTo'));
 assert.ok(bg.includes('context.fill()'));
 assert.ok(!bg.includes('context.stroke'));
 assert.ok(!bg.includes('context.fillText'));
 assert.ok(!bg.includes('context.ellipse'));
});
test('critically damped physical morph settles on exact target',()=>{
 const src=app.slice(app.indexOf('function advanceAxis'),app.indexOf('function currentGeometry'));
 const advance=vm.runInNewContext(src+';advanceGeometry');
 const state={w:220,h:94,r:47,vw:0,vh:0,vr:0},target={w:156,h:156,r:78};
 assert.ok(advance(state,target,.016));
 assert.ok(state.w<220&&state.w>156&&state.h>94&&state.h<156&&state.r>47&&state.r<78);
 let i=0;while(advance(state,target,.016)&&++i<200){}
 assert.ok(i<200);
 assert.equal(state.w,156);assert.equal(state.h,156);assert.equal(state.r,78);
 assert.equal(state.vw,0);assert.equal(state.vh,0);assert.equal(state.vr,0);
 assert.equal(advance(state,{w:220,h:94,r:18},.016,true),false);
 assert.equal(state.r,18);
 assert.ok(app.includes('radius:r'));
 assert.ok(app.includes('if(morphing||mx||my)schedule()'));
});

test('spring motion is frame-rate independent and has no overshoot from rest',()=>{
 const src=app.slice(app.indexOf('function advanceAxis'),app.indexOf('function currentGeometry'));
 const advance=vm.runInNewContext(src+';advanceAxis');
 const a={x:0,vx:0},b={x:0,vx:0};
 for(let i=0;i<30;i++){advance(a,'x','vx',100,1/60,12);assert.ok(a.x>=0&&a.x<=100)}
 for(let i=0;i<60;i++)advance(b,'x','vx',100,1/120,12);
 assert.ok(Math.abs(a.x-b.x)<1e-8);
 assert.ok(Math.abs(a.vx-b.vx)<1e-8);
 const velocity=a.vx;advance(a,'x','vx',0,.001,12);
 assert.ok(Math.abs(a.vx-velocity)<20);
});
