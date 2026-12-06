import {test} from 'node:test';
import assert from 'node:assert/strict';
import {maskValue,glyphFor,outputSize} from '../video-lab-effects.js';
test('warm overlay distinguishes red from blue',()=>{assert.ok(maskValue(240,100,90,'warm')>.8);assert.equal(maskValue(70,150,210,'warm'),0)});
test('glyphs follow luminance',()=>{assert.equal(glyphFor(0,0,0,['.','2']),'.');assert.equal(glyphFor(255,255,255,['.','2']),'2')});
test('export preserves aspect within chosen bounds',()=>{assert.deepEqual(outputSize(1920,1080,720),[720,404]);assert.deepEqual(outputSize(1080,1920,1080),[606,1080]);assert.deepEqual(outputSize(320,240,720),[320,240])});
