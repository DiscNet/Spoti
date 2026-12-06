import test from 'node:test';
import assert from 'node:assert/strict';
import {ribbons,ribbonBounds,grainAt} from '../assets/vinyl-extrusion.js';
test('extrusion starts at circular grooves outside the center label and fits its canvas',()=>{
 for(const b of ribbons){const p=ribbonBounds(b);assert.ok(b.r<=48&&b.inner>=27&&b.inner<b.r);assert.ok(b.start>0&&b.end<180&&b.end>b.start);assert.ok(p.bottom+b.length<=148);for(const [x,y] of [[p.x0,p.y0],[p.x1,p.y1]])assert.ok(Math.abs(Math.hypot(x-50,y-50)-b.r)<1e-9);}
});
test('grain is stable and bounded, with different spatial samples',()=>{const values=Array.from({length:20},(_,i)=>grainAt(i,17));assert.ok(values.every(n=>n>=0&&n<=1));assert.equal(grainAt(9,17),values[9]);assert.ok(new Set(values).size>15)});
