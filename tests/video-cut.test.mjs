import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dimensions,geometry,trimBounds,MAX_AREA} from '../video-cut-math.js';
test('preserves native size and fits limits',()=>{assert.deepEqual(dimensions(640,480),[640,480]);const [w,h]=dimensions(3840,2160);assert.ok(w<=1920&&h<=1920&&w*h<=MAX_AREA);assert.equal(w%2,0);assert.equal(h%2,0)});
test('portrait crop is centered and movable',()=>{const center=geometry(1920,1080,1080,1920);assert.equal(center.h,1920);assert.ok(center.x<0);assert.equal(geometry(1920,1080,1080,1920,'crop',1,0,.5).x,0)});
test('contain keeps full picture',()=>{const g=geometry(1920,1080,1080,1080,'contain');assert.equal(g.w,1080);assert.ok(g.y>0)});
test('trim clamps invalid ranges',()=>{assert.deepEqual(trimBounds(-3,12,10),[0,10]);assert.deepEqual(trimBounds(3,2,10),[3,3.1])});
