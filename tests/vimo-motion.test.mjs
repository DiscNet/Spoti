import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext, Script} from 'node:vm';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('both entrypoints load the shared motion assets before their controllers', () => {
  for (const [page, controller] of [['home.html','home-motion.js'],['index.html','tools-motion.js']]) {
    const html = read(page);
    assert.ok(html.includes('/vimo-motion.css?v=1'));
    assert.ok(html.indexOf('/vimo-motion.js?v=1') < html.indexOf('/' + controller));
  }
  const css = read('vimo-motion.css'), js = read('vimo-motion.js');
  assert.doesNotThrow(() => new Script(js));
  for (const token of ['--vm-ease','--vm-stagger','--vm-pull','--vm-wipe','--vm-glitch','--vm-matte']) assert.ok(css.includes(token));
  assert.match(css,/feTurbulence/); assert.match(css,/pointer-events:\s*none/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(js,/\.2, 58/); assert.match(js,/\.5, 42/); assert.match(js,/1\.2, 24/);
  assert.match(read('tools-motion.js'),/VimoMotion\.wipe\(panel\)/);
  assert.match(read('liquid-glass.js'),/lens.className='glass-traveller'/);
});

function fixture(initialReduced = false) {
  const events = new Map(), media = {matches:initialReduced,addEventListener(_,fn){this.change=fn}};
  const attributes = new Set(), root = {
    dataset:{motion:'playing'},
    hasAttribute:n=>attributes.has(n),
    toggleAttribute(n,on){if(on)attributes.add(n);else attributes.delete(n)}
  };
  let grain, soundButton, audioStarts=0, animations=0, canceled=0;
  class Audio { constructor(){audioStarts++} }
  class Element { animate(){} }
  const host={append(node){soundButton=node}}, panel={
    hidden:false, contains:()=>false,
    animate(frames,opts){
      animations++; assert.match(frames[0].clipPath,/7%/); assert.equal(opts.duration,340);
      return {cancel(){canceled++},finished:new Promise(()=>{})};
    }
  };
  const doc = {
    documentElement:root, hidden:false, activeElement:null,
    body:{classList:{contains:n=>n==='vimo-workspace'},append(el){grain=el}},
    querySelector:()=>null, querySelectorAll:()=>[],
    getElementById:()=>({parentElement:host}),
    createElement:()=>({setAttribute(n,v){this[n]=v},addEventListener(){}}),
    addEventListener(n,fn){events.set(n,fn)}, dispatchEvent(){},
  };
  const win = {AudioContext:Audio,addEventListener(){}};
  runInNewContext(read('vimo-motion.js'),{
    document:doc,window:win,Element,Event:class{},matchMedia:()=>media,
    getComputedStyle:()=>({getPropertyValue:n=>n==='--vm-wipe'?'340ms':'cubic-bezier(.19,.75,.23,1)'})
  });
  return {root,doc,media,panel,win,events,grain,soundButton,counts:()=>({audioStarts,animations,canceled})};
}
test('grain is inert, audio starts disabled, and a second wipe cancels the first', () => {
  const f=fixture();
  assert.equal(f.grain['aria-hidden'],'true');
  assert.equal(f.soundButton['aria-pressed'],'false');
  assert.equal(f.counts().audioStarts,0);
  f.win.VimoMotion.wipe(f.panel); f.win.VimoMotion.wipe(f.panel);
  assert.deepEqual(f.counts(),{audioStarts:0,animations:2,canceled:1});
  f.root.dataset.motion='paused'; f.events.get('spoti:motion')();
  assert.equal(f.counts().canceled,2);
  f.win.VimoMotion.wipe(f.panel);
  assert.equal(f.counts().animations,2);
});
test('system reduced motion skips wipes and responds to preference changes', () => {
  const f=fixture(true);
  f.win.VimoMotion.wipe(f.panel); assert.equal(f.counts().animations,0);
  f.media.matches=false; f.media.change();
  f.win.VimoMotion.wipe(f.panel); assert.equal(f.counts().animations,1);
  f.media.matches=true; f.media.change();
  assert.equal(f.counts().canceled,1);
});
