import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../liquid-glass.js',import.meta.url),'utf8');
new vm.Script(source);
const part=source.slice(source.indexOf('  const V7='),source.indexOf('  function bakeV7'));
const {V7,opticalV7,spectral}=vm.runInNewContext(part+';({V7,opticalV7,spectral})');
test('v7 preserves optical lab defaults and normalized spectral weights',()=>{
 assert.deepEqual(Object.values(V7),[1.9,65,45,15,1.7,1]);
 for(let c=0;c<3;c++)assert.ok(Math.abs(spectral.reduce((a,s)=>a+s[1][c],0)-1)<1e-10);
});
test('rounded capsule has continuous zero transverse normal at center and mirrored displacement',()=>{
 const w=300,h=60,r=30,a=opticalV7(0,0,w,h,r);
 assert.ok(Math.abs(a.dx)<1e-12);assert.ok(Math.abs(a.dy)<1e-12);
 for(const y of [.01,1,5,14,25,29]){
  const p=opticalV7(20,y,w,h,r),q=opticalV7(20,-y,w,h,r);
  assert.ok(Object.values(p).every(Number.isFinite));assert.ok(Math.abs(p.dy+q.dy)<1e-9);
 }
 assert.ok(Math.abs(opticalV7(20,.001,w,h,r).dy)<.01);
 assert.ok(Math.abs(opticalV7(20,22,w,h,r).cy)>0);
});

test('all category and tool pills receive independent v7 optical filters',()=>{
 assert.ok(source.includes('.category-tabs > .category-tab,.tool-tabs > .tool-tab'));
 const css=readFileSync(new URL('../liquid-glass.css',import.meta.url),'utf8');
 assert.ok(css.includes('[data-optical="ready"]::before'));
 assert.ok(css.includes('>:is(.category-tab,.tool-tab)[data-optical="ready"]'));
});
