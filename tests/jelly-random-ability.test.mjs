import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveRoundLoadout,RANDOM_ABILITY} from '../jelly/random-ability.js';
const enabled=[14,3,16,24,25,9];
test('random round slots choose only active abilities',()=>{const seen=new Set();for(let i=0;i<1000;i++)seen.add(resolveRoundLoadout(enabled,[14,null,null],()=>i/1000)[0]);assert.deepEqual([...seen].sort((a,b)=>a-b),[3,9,16,24,25]);});
test('lobby selection remains unchanged when a round starts',()=>{const selection=[14,16,14];assert.deepEqual(resolveRoundLoadout(enabled,selection,()=>0),[3,16,3]);assert.deepEqual(selection,[14,16,14]);});
test('multiple random slots can select the same ability',()=>{assert.deepEqual(resolveRoundLoadout(enabled,[14,14,14],()=>0),[3,3,3]);});
test('random slots can repeat a manually selected ability',()=>{assert.deepEqual(resolveRoundLoadout(enabled,[3,14,14],()=>0),[3,3,3]);});
test('new rounds draw again and may repeat the previous result',()=>{const selection=[14,16,null];const a=resolveRoundLoadout(enabled,selection,()=>0),b=resolveRoundLoadout(enabled,selection,()=>.99),c=resolveRoundLoadout(enabled,selection,()=>.99);assert.deepEqual(a,[3,16,null]);assert.deepEqual(b,[9,16,null]);assert.deepEqual(c,b);});
test('empty pool and unavailable abilities are safe',()=>{assert.deepEqual(resolveRoundLoadout([RANDOM_ABILITY],[14,16,null]),[null,null,null]);});
test('new enabled abilities enter pool automatically',()=>{assert.deepEqual(resolveRoundLoadout([14,11],[14,null,null],()=>0),[11,null,null]);});
test('fixed slots and empty slots never consume a random draw',()=>{let calls=0;assert.deepEqual(resolveRoundLoadout(enabled,[3,16,null],()=>{calls++;return 0}),[3,16,null]);assert.equal(calls,0);});

test('three manually selected copies persist into the arena',()=>{for(const id of [3,9,16,24,25,26,29])assert.deepEqual(resolveRoundLoadout([14,id],[id,id,id]),[id,id,id]);});
