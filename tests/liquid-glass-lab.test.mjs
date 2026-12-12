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
