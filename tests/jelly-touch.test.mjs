import test from 'node:test';
import assert from 'node:assert/strict';
import {joystickVector,TouchState} from '../jelly/touch-controls.js';
import {cleanInput} from '../jelly/online.js';
test('analog dead zone and proportional travel',()=>{
 assert.deepEqual(joystickVector(0,0,50),{x:0,y:0,knobX:0,knobY:0});
 assert.equal(joystickVector(8,0,50).x,0);
 const v=joystickVector(25,0,50);assert.ok(v.x>0&&v.x<1);
 assert.equal(v.knobX,25);
 assert.equal(joystickVector(100,0,50).x,1);
});
test('diagonals have unit magnitude, not extra speed',()=>{
 const v=joystickVector(-100,-100,50);
 assert.ok(Math.abs(Math.hypot(v.x,v.y)-1)<1e-10);
 assert.ok(Math.abs(Math.hypot(v.knobX,v.knobY)-50)<1e-10);
 assert.ok(v.x<0&&v.y<0);
});
test('movement, jump and three abilities are independently held',()=>{
 const t=new TouchState();t.x=.6;t.y=-.4;
 for(const [i,action] of ['jump','slot0','slot1','slot2'].entries())assert.equal(t.press(i,action),true);
 assert.deepEqual(t.read(),{left:false,right:true,up:true,down:false,jump:true,slots:[true,true,true],move:{x:.6,y:-.4},direction:{x:.6,y:-.4}});
 t.consume();t.release(2);assert.deepEqual(t.read().slots,[true,false,true]);
 assert.equal(t.read().jump,true);t.clear();assert.equal(t.read().direction,null);assert.equal(t.read().jump,false);
});
test('short taps survive until consumed and touch players are isolated',()=>{
 const a=new TouchState(),b=new TouchState();
 a.press(1,'slot2');a.release(1);assert.equal(a.read().slots[2],true);assert.equal(b.read().slots[2],false);
 a.consume();assert.equal(a.read().slots[2],false);
});
test('online packets preserve analog magnitude and constrain invalid vectors',()=>{
 const t=new TouchState();t.x=.4;t.y=.3;t.press(1,'slot1');
 const packet=cleanInput(t.read());assert.deepEqual(packet.move,{x:.4,y:.3});assert.deepEqual(packet.slots,[false,true,false]);
 assert.equal(cleanInput({move:{x:NaN,y:0}}).move,null);
 const v=cleanInput({move:{x:5,y:5}}).move;assert.ok(Math.abs(Math.hypot(v.x,v.y)-1)<1e-10);
});
