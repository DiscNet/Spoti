import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultBindings,normalizeBindings,changeBinding,bindingLabel,KeyboardMouseState,readKeyboardActions,usesBinding} from '../jelly/keyboard-mouse.js';
test('all three mouse buttons and old keyboard aliases map to independent slots',()=>{
 const state=new KeyboardMouseState(),bindings=defaultBindings();
 for(const [code,slot] of [['Mouse0',0],['Mouse2',1],['Mouse1',2],['KeyQ',0],['KeyE',1],['KeyR',2]]){
  state.press(code);assert.deepEqual(readKeyboardActions(state,bindings).slots,[0,1,2].map(i=>i===slot));state.release(code);state.consume();
 }
});
test('mouse chords, hold, release and short clicks survive fixed simulation ticks',()=>{
 const s=new KeyboardMouseState(),b=defaultBindings();
 s.press('Mouse0');s.press('Mouse2');s.consume();assert.deepEqual(readKeyboardActions(s,b).slots,[true,true,false]);
 s.release('Mouse0');assert.deepEqual(readKeyboardActions(s,b).slots,[false,true,false]);
 s.press('KeyE');s.release('Mouse2');s.consume();assert.deepEqual(readKeyboardActions(s,b).slots,[false,true,false]);
 s.release('KeyE');s.press('Mouse1');s.release('Mouse1');assert.deepEqual(readKeyboardActions(s,b).slots,[false,false,true]);
 s.consume();assert.deepEqual(readKeyboardActions(s,b).slots,[false,false,false]);s.press('Mouse0');s.clear();assert.equal(s.held.size,0);assert.equal(s.taps.size,0);
});
test('custom mapping changes exact action, rejects duplicates and preserves secondary keyboard',()=>{
 const b=defaultBindings(),r=changeBinding(b,'slot2',0,'KeyF');assert.ok(r.ok);
 assert.deepEqual(r.bindings.slot2,['KeyF','KeyE']);assert.equal(usesBinding(r.bindings,'Mouse2'),false);
 assert.equal(changeBinding(b,'slot2',0,'Mouse0').ok,false);
 assert.equal(changeBinding(b,'slot2',0,'ArrowUp').ok,false);
 assert.equal(changeBinding(b,'slot2',0,'Escape').ok,false);
 assert.equal(changeBinding(b,'slot2',0,null).ok,false);
 const removed=changeBinding(b,'slot2',1,null);assert.ok(removed.ok);assert.equal(removed.bindings.slot2[1],null);
 assert.deepEqual(normalizeBindings(JSON.parse(JSON.stringify(r.bindings))),r.bindings);
 assert.deepEqual(normalizeBindings({slot1:['Mouse0',null]}),b);
 const s=new KeyboardMouseState();s.press('KeyF');s.press('KeyP');
 assert.deepEqual(readKeyboardActions(s,r.bindings).slots,[false,true,false]);assert.deepEqual(readKeyboardActions(s,r.bindings,true).slots,[true,false,false]);
 assert.equal(bindingLabel('Mouse1'),'Mouse central');
});
test('arena and online consume the same mapped inputs; UI captures mouse chords via mouse events',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('jelly/app.js'),html=read('jelly/index.html');
 assert.ok(app.includes("addEventListener('mousedown'"));assert.ok(app.includes("addEventListener('mouseup'"));assert.ok(app.includes('readKeyboardActions(keyboardInput,keyboardBindings,secondary)'));
 assert.ok(app.includes("const input=readNetworkInput(1,gamepads)"));assert.ok(app.includes('keyboardInput.consume();touchControls.consume(deviceSeats[1])'));assert.ok(!app.includes('mouseAbilityHeld'));
 assert.ok(html.includes('id="j-bind-grid"'));assert.ok(html.includes('id="j-bind-dialog"'));
});
