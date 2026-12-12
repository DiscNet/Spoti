import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../appearance.js',import.meta.url),'utf8');
function boot(dark=false,saved={}){
 const values=new Map(Object.entries(saved)),events={},system={matches:dark,addEventListener(_,fn){this.change=fn}},root={dataset:{}};
 const document={documentElement:root,querySelector:()=>null,querySelectorAll:()=>[],dispatchEvent(){},addEventListener(k,f){events[k]=f}};
 const window={addEventListener(k,f){events[k]=f}};
 vm.runInNewContext(src,{document,window,matchMedia:()=>system,localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},Event:class{}});
 return {api:window.VimoAppearance,root,values,system,events};
}
test('browser follows system and explicit modes persist',()=>{
 const t=boot(false);assert.equal(t.root.dataset.vimoTheme,'light');t.system.matches=true;t.system.change();assert.equal(t.root.dataset.vimoTheme,'dark');
 t.api.setMode('light');assert.equal(t.root.dataset.vimoTheme,'light');t.system.change();assert.equal(t.root.dataset.vimoTheme,'light');
 assert.equal(t.values.get('vimo.appearance.mode'),'light');
});
test('personal default is independent of system and restored',()=>{
 const t=boot(true,{'vimo.appearance.mode':'user','vimo.appearance.personal':'light'});
 assert.equal(t.root.dataset.vimoTheme,'light');t.api.setPersonal('dark');assert.equal(t.root.dataset.vimoTheme,'dark');
 t.api.setMode('browser');t.system.matches=false;t.system.change();assert.equal(t.root.dataset.vimoTheme,'light');
 t.api.setMode('user');assert.equal(t.root.dataset.vimoTheme,'dark');
});
test('invalid preference safely falls back',()=>{
 const t=boot(true,{'vimo.appearance.mode':'invalid','vimo.appearance.personal':'invalid'});
 assert.equal(t.api.get().mode,'browser');assert.equal(t.api.get().personal,'dark');
});

test('direct toggle changes resolved theme and persists without opening a menu',()=>{
 const t=boot(true);
 t.api.toggle();assert.equal(t.root.dataset.vimoTheme,'light');assert.equal(t.values.get('vimo.appearance.mode'),'light');
 t.api.toggle();assert.equal(t.root.dataset.vimoTheme,'dark');assert.equal(t.values.get('vimo.appearance.personal'),'dark');
});

test('accent cycles independently and persists across sessions',()=>{
 const t=boot(true);assert.equal(t.api.get().accent,'purple');t.api.cycleAccent();assert.equal(t.root.dataset.vimoAccent,'green');
 t.api.toggle();assert.equal(t.root.dataset.vimoAccent,'green');assert.equal(t.root.dataset.vimoTheme,'light');
 t.api.cycleAccent();assert.equal(t.values.get('vimo.appearance.accent'),'wine');assert.equal(boot(false,{'vimo.appearance.accent':'wine'}).api.get().accent,'wine');
 t.api.cycleAccent();assert.equal(t.api.get().accent,'purple');t.api.setAccent('invalid');assert.equal(t.api.get().accent,'purple');
});
