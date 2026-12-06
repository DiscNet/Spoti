import {test} from 'node:test';import assert from 'node:assert/strict';import {dimensions,boundary,maskAt} from '../pixel-gradient.js';
const o={steps:1,edge:.49,slope:.45,wave:.45,feather:.035};
test('exports landscape and portrait dimensions',()=>{assert.deepEqual(dimensions('3:2',1800),[1800,1200]);assert.deepEqual(dimensions('9:16',1800),[1013,1800]);assert.deepEqual(dimensions('1:1',1800,{width:800,height:400}),[1800,900])});
test('mask produces consistent stepped cells',()=>{assert.equal(maskAt(.401,.401,o,40,27),maskAt(.402,.402,o,40,27));assert.equal(maskAt(.5,.05,o,40,27),0);assert.equal(maskAt(.5,.95,o,40,27),1);assert.ok(boundary(.9,o)>boundary(.1,o))});
