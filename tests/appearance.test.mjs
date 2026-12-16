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
 const t=boot(false);assert.equal(t.root.dataset.vimoTheme,'dark');t.api.setMode('browser');assert.equal(t.root.dataset.vimoTheme,'light');t.system.matches=true;t.system.change();assert.equal(t.root.dataset.vimoTheme,'dark');
 t.api.setMode('light');assert.equal(t.root.dataset.vimoTheme,'light');t.system.change();assert.equal(t.root.dataset.vimoTheme,'light');
 assert.equal(t.values.get('vimo.appearance.v2.mode'),'light');
});
test('personal default is independent of system and restored',()=>{
 const t=boot(true,{'vimo.appearance.v2.mode':'user','vimo.appearance.v2.personal':'light'});
 assert.equal(t.root.dataset.vimoTheme,'light');t.api.setPersonal('dark');assert.equal(t.root.dataset.vimoTheme,'dark');
 t.api.setMode('browser');t.system.matches=false;t.system.change();assert.equal(t.root.dataset.vimoTheme,'light');
 t.api.setMode('user');assert.equal(t.root.dataset.vimoTheme,'dark');
});
test('invalid preference safely falls back',()=>{
 const t=boot(true,{'vimo.appearance.v2.mode':'invalid','vimo.appearance.v2.personal':'invalid'});
 assert.equal(t.api.get().mode,'dark');assert.equal(t.api.get().personal,'dark');
});

test('direct toggle changes resolved theme and persists without opening a menu',()=>{
 const t=boot(true);
 t.api.toggle();assert.equal(t.root.dataset.vimoTheme,'light');assert.equal(t.values.get('vimo.appearance.v2.mode'),'light');
 t.api.toggle();assert.equal(t.root.dataset.vimoTheme,'dark');assert.equal(t.values.get('vimo.appearance.v2.personal'),'dark');
});

test('fixed identity ignores legacy preferences and attempts to switch',()=>{
 const t=boot(true,{'vimo.appearance.accent':'wine'});
 assert.equal(t.api.get().accent,'purple');
 t.api.setAccent('green');t.api.cycleAccent();assert.equal(t.root.dataset.vimoAccent,'purple');
 t.api.toggle();assert.equal(t.root.dataset.vimoTheme,'light');assert.equal(t.root.dataset.vimoAccent,'purple');
 t.values.set('vimo.appearance.accent','green');t.events.storage({key:'vimo.appearance.accent'});assert.equal(t.root.dataset.vimoAccent,'purple');
});

test('release resets legacy theme once, then restores explicit local preferences',()=>{
 const first=boot(false,{'vimo.appearance.mode':'light','vimo.appearance.personal':'light'});
 assert.equal(first.api.get().mode,'dark');assert.equal(first.root.dataset.vimoTheme,'dark');
 first.system.change();assert.equal(first.root.dataset.vimoTheme,'dark');
 first.api.toggle();assert.equal(first.root.dataset.vimoTheme,'light');
 const next=boot(true,Object.fromEntries(first.values));assert.equal(next.root.dataset.vimoTheme,'light');
 const other=boot(false);assert.equal(other.root.dataset.vimoTheme,'dark');
 next.values.set('vimo.appearance.v2.mode','dark');next.events.storage({key:'vimo.appearance.v2.mode'});assert.equal(next.root.dataset.vimoTheme,'dark');
});
