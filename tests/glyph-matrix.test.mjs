import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GLYPHS,glyphLevel,spectralColor,cellTone,gridSize} from '../glyph-matrix.js';
test('six fixed 7x7 glyphs, increasing density',()=>{assert.equal(GLYPHS.length,6);let previous=0;for(const shape of GLYPHS){assert.equal(shape.length,7);assert.ok(shape.every(r=>/^[01]{7}$/.test(r)));const density=shape.join('').replace(/0/g,'').length;assert.ok(density>previous);previous=density}});
test('tone traverses each shape',()=>{assert.deepEqual([0,.2,.4,.6,.8,1].map(glyphLevel),[0,1,2,3,4,5]);assert.deepEqual(spectralColor(1),[255,255,255])});
test('black stays black and white reaches full emission',()=>{const o={contrast:1,brightness:0,gamma:1,cutoff:.06,gain:1.1,invert:false};assert.equal(cellTone(0,0,0,o),0);assert.equal(cellTone(255,255,255,o),1);assert.ok(cellTone(0,0,255,o)>0)});
test('square pitch, source aspect and bounded grid',()=>{const g=gridSize(1229,1536,42);assert.equal(g.cols,42);assert.equal(g.rows,52);assert.equal(g.h,1800);assert.ok(Math.abs(g.w/g.cols-g.h/g.rows)<1);assert.ok(gridSize(1,10000,160).rows<=260)});
