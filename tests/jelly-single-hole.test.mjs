import test from 'node:test';import assert from 'node:assert/strict';import {HOLE,holePlacementBlocked} from '../jelly/black-hole.js';
test('first cast allowed in an empty arena',()=>assert.equal(holePlacementBlocked([], [{holeClock:-1}]),false));
test('active hole blocks all players and duplicate slots',()=>assert.equal(holePlacementBlocked([{seat:0}],[{holeClock:-1},{holeClock:-1}]),true));
test('wind-up reserves the only hole for the first caster',()=>{const a={holeClock:0},b={holeClock:-1};assert.equal(holePlacementBlocked([],[a,b],b),true);assert.equal(holePlacementBlocked([],[a,b],a),false)});
test('cancelled or eliminated caster releases reservation',()=>{assert.equal(holePlacementBlocked([],[{holeClock:-1}]),false);assert.equal(holePlacementBlocked([],[{holeClock:0,eliminated:true}]),false)});
test('next round without a hole permits a new cast',()=>assert.equal(holePlacementBlocked([],[]),false));
