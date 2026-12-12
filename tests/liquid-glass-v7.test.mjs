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

test('navigation has exactly one optical traveller per bar and no individual button filters',()=>{
 const selector=source.match(/const nodes=\[\.\.\.document\.querySelectorAll\('([^']+)'\)\]/)[1];
 assert.ok(!selector.includes('.category-tab,')&&!selector.includes('.tool-tab,'));
 assert.ok(source.includes('nodes.push(lens);attachPixelLens(lens);'));
 assert.ok(source.includes('if(state.opticalSelection){paint(state);refresh(state.lens);schedulePixels();}'));
 assert.ok(source.includes('if(state.opticalSelection)pixelFallback(state.lens)'));
 const css=readFileSync(new URL('../liquid-glass.css',import.meta.url),'utf8');
 assert.ok(css.includes('>.glass-traveller[data-optical="ready"]'));
 assert.ok(!css.includes('>:is(.category-tab,.tool-tab)[data-optical="ready"]'));
 assert.ok(css.includes('background:transparent!important;border:0!important;box-shadow:none!important'));
});

test('selection samples the live header canvas with V7 spectral displacement and draws full lens pixels',()=>{
 assert.ok(source.includes("document.querySelector('.studio-fluted-canvas')"));
 assert.ok(source.includes('sc.drawImage(preparedScene,'));
 assert.ok(source.includes('const raw=sc.getImageData(0,0,sw,sh).data'));
 assert.ok(source.includes('const p=opticalV7((x+.5)/kx-w/2'));
 assert.ok(source.includes('ctx.putImageData(entry.image,0,0)'));
 assert.ok(source.includes("lens.dataset.v7Pixels='ready'"));
 const fluted=readFileSync(new URL('../fluted.js',import.meta.url),'utf8');
 assert.equal((fluted.match(/spoti:fluted-frame/g)||[]).length,2);
});

test('optimized GPU reuses texture and worker is an actual pixel fallback',()=>{
 const gpu=readFileSync(new URL('../liquid-glass-optical-gpu.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../liquid-glass-optical-worker.js',import.meta.url),'utf8');
 new vm.Script(gpu);new vm.Script(worker);
 assert.ok(gpu.includes('gl.texSubImage2D'));
 assert.ok(gpu.includes('uniform vec2 uSize,uResolution'));
 assert.ok(gpu.includes('refract(vec3(0.,0.,-1.)'));
 assert.ok(source.includes('new Worker(\'/liquid-glass-optical-worker.js?v=optimized1\')'));
 assert.ok(source.includes('if(queueWorker(entry,raw,sw,sh,cw,ch))return;'));
 assert.ok(source.includes('rangeQueue=new Set()'));
 assert.ok(worker.includes('postMessage({id,key,serial,cw,ch,out:out.buffer}'));
});

test('mobile uses direct composited canvases, limits render work and morphs the lower navigation frame',()=>{
 const gpu=readFileSync(new URL('../liquid-glass-optical-gpu.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../liquid-glass.css',import.meta.url),'utf8');
 assert.ok(!gpu.includes('ctx.drawImage(surface'));
 assert.ok(!gpu.includes('gl.getError()'));
 assert.ok(source.includes('window.VimoGlassOptimized?.draw({surface,'));
 assert.ok(source.includes('compact.matches?1000/24:1000/45'));
 assert.ok(source.includes('if(compact.matches||node.dataset.v7Pixels'));
 assert.ok(source.includes("frame.className='glass-frame'"));
 assert.ok(source.includes('function naturalToolWidth(nav)'));
 assert.ok(source.includes("toolBar.style.width=next+'px'"));
 assert.ok(css.includes('transition:width .40s'));
});

test('source compositing is shared within each frame and hidden sections avoid raster work',()=>{
 assert.ok(source.includes('renderSelection(lens,entry,sceneBounds,sceneReady)'));
 assert.ok(source.includes('if(!visible){pendingTiles.clear();return}'));
 assert.ok(source.includes("if(!entry||input.closest('[hidden]'))return"));
 assert.ok(source.includes("frame.style.transform='translateX('+nav.scrollLeft+'px)'"));
});

test('navigation blur is shared, CSS-pixel-scaled and applied before optical rendering',()=>{
 const part=source.slice(source.indexOf('function navigationBlurRadius'),source.indexOf('function prepareScene'));
 const radius=vm.runInNewContext(part+';navigationBlurRadius');
 assert.equal(radius(400,200,{width:400,height:200},true),3.5);
 assert.equal(radius(800,400,{width:400,height:200},false),7);
 assert.equal(radius(200,100,{width:400,height:200},false),2.5);
 assert.ok(source.includes("preparedCtx.filter='blur('+radius+'px)'"));
 assert.ok(source.includes('preparedCtx.drawImage(softScratch,0,0,w,h)'));
 assert.ok(source.includes('scene:preparedScene,revision:textureRevision'));
 assert.ok(source.includes('&&prepareScene(sceneBounds)'));
 const css=readFileSync(new URL('../liquid-glass.css',import.meta.url),'utf8');
 assert.ok(css.includes('>.glass-frame:not([data-v7-pixels="ready"])'));
});
