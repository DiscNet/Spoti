import test from 'node:test';
import assert from 'node:assert/strict';
import {motionAt, follow, cycles, softenPin} from '../home-audio-motion.js';

test('spin, frequency and docking progress together without a stop or reversal',()=>{
  let prev=motionAt(-.08);
  assert.equal(prev.turns,0);
  for (let i=-79;i<=1000;i++) {
    const next=motionAt(i/1000);
    assert.ok(next.turns>prev.turns);
    assert.ok(next.dock>=prev.dock && next.reveal>=prev.reveal);
    for (const compact of [true,false]) {
      assert.ok(cycles(next.turns,compact)>cycles(prev.turns,compact));
    }
    prev=next;
  }
  assert.equal(prev.dock,1);
  assert.equal(prev.reveal,1);
  assert.ok(Math.abs(prev.turns-1.5)<1e-12);
  assert.ok(motionAt(.65).dock>0);
});

test('a wheel impulse settles consistently at different frame rates and reverses smoothly',()=>{
  const samples=[30,60,120].map(rate=>{
    const state={position:0,velocity:0};
    for(let i=0;i<rate/5;i++) follow(state,1,1/rate);
    const mid=state.position;
    assert.ok(mid>0 && mid<1);
    follow(state,0,.001);
    assert.ok(state.velocity>0);
    for(let i=0;i<rate;i++) follow(state,0,1/rate);
    assert.equal(state.position,0);
    return mid;
  });
  assert.ok(Math.max(...samples)-Math.min(...samples)<1e-8);
});

test('screen-space velocity stays continuous across both sticky edges and angular ramps',()=>{
  function check(fn,x) {
    const h=.00001;
    const left=(fn(x)-fn(x-h))/h, right=(fn(x+h)-fn(x))/h;
    assert.ok(Math.abs(left-right)<.001);
  }
  for(const x of [-.08,.22,.48,.61,.65,.7,.94,1]){
    for (const key of ['turns','dock','reveal']) check(p=>motionAt(p)[key],x);
  }
  for(const [height,span] of [[844,1182],[760,1406],[390,507]]) {
    const y=t=>Math.max(0,-t)-Math.max(0,t-span)+softenPin(t,span,height);
    check(y,0);
    check(y,span);
    assert.equal(y(span/2),0);
  }
});
