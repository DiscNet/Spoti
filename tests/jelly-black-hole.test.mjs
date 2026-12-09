import test from 'node:test';
import assert from 'node:assert/strict';
import {HOLE,makeHole,growHole,advanceHole,holePull,mergeHoles,activePlatforms,castFrame,holeTargetRadius,growthCurve,playerHoleDelta,platformHoleAcceleration,arenaPlatformPull,arenaPlayerDelta,arenaHoleField,fieldEase} from '../jelly/black-hole.js';
test('source cast timing matches three enter and three exit frames',()=>{assert.equal(castFrame(0),0);assert.equal(castFrame(5/60),1);assert.equal(castFrame(15/60),3);assert.equal(castFrame(29/60),5)});
test('source growth radius scales with mass and world scale',()=>{assert.ok(holeTargetRadius(40,10)>holeTargetRadius(15,10));assert.equal(holeTargetRadius(15,20),2*holeTargetRadius(15,10))});
test('hole attraction is radial and limited to its influence area',()=>{const h=makeHole(100,100,10,0);h.r=20;assert.ok(holePull(h,130,100,10).x<0);assert.equal(holePull(h,300,100,10).x,0);assert.equal(holePull(h,100,100,10).x,0)});
test('gravity falloff includes extra distance normalization',()=>{const h=makeHole(0,0,10,0);h.r=20;const a=holePull(h,30,0,10).x,b=holePull(h,60,0,10).x;assert.ok(Math.abs(a/b-16)<1e-6)});
test('absorption increases mass and radius without discontinuity',()=>{const h=makeHole(0,0,10,0);advanceHole(h,1,10);const r=h.r;growHole(h,15,10);assert.equal(h.mass,31);assert.equal(h.r,r);advanceHole(h,1,10);assert.ok(h.r>r)});
test('overlapping holes merge with source growth bonus',()=>{const a=makeHole(0,0,10,0),b=makeHole(0,0,10,1);const holes=[a,b];mergeHoles(holes,10);assert.equal(holes.length,1);assert.equal(holes[0].mass,41)});
test('absorbed islands do not participate in active geometry',()=>{assert.equal(activePlatforms({platforms:[{id:0,swallowed:true},{id:1}]}).length,1);assert.equal(activePlatforms(null).length,0)});

test('source animation selects all twelve ground and air frames',()=>{assert.equal(castFrame(0,false),6);assert.equal(castFrame(15/60,false),9);assert.equal(castFrame(29/60,false),11)});
test('source Hermite growth overshoots and settles at the serialized end',()=>{assert.equal(growthCurve(0),0);assert.ok(growthCurve(.3)>1);assert.equal(growthCurve(.65),1)});
test('player uses per-tick external velocity force rather than rigid body integration',()=>{const h=makeHole(0,0,10,0);h.r=20;const f=holePull(h,30,0,10),d=playerHoleDelta(h,30,0,10,1/60);assert.ok(Math.abs(d.x-f.x*HOLE.playerForce*35)<1e-9)});
test('rounded platform uses squared-distance gate and inverse mass',()=>{const h=makeHole(0,0,10,0);h.r=20;const a=platformHoleAcceleration(h,{x:20,y:0,mass:15},10),b=platformHoleAcceleration(h,{x:20,y:0,mass:40},10),c=platformHoleAcceleration(h,{x:20,y:0,mass:15},10,true);assert.ok(Math.abs(a.x/b.x-40/15)<1e-9);assert.ok(Math.abs(c.x/a.x-.1)<1e-9);assert.equal(platformHoleAcceleration(h,{x:40,y:0,mass:15},10).x,0)});

test('wide platform is pulled even with center outside original squared-distance gate',()=>{const h=makeHole(0,0,10,0);h.r=14;h.age=1;const p={x:130,y:0,half:70,rad:15,mass:40,angle:0};assert.equal(platformHoleAcceleration(h,p,10).x,0);assert.ok(arenaPlatformPull(h,p,10).x<0)});
test('arena field reaches a nearby player and falls off smoothly',()=>{const h=makeHole(0,0,10,0);h.r=14;h.age=1;const a=arenaPlayerDelta(h,{x:45,y:0,r:7.6},10,1/60),b=arenaPlayerDelta(h,{x:65,y:0,r:7.6},10,1/60);assert.ok(a.x<b.x&&b.x<0);assert.equal(arenaHoleField(h,300,0,10).x,0)});
test('arena field respects mass and controlled platform multiplier',()=>{const h=makeHole(0,0,10,0);h.r=14;h.age=1;const p={x:90,y:0,half:20,rad:10,mass:15,angle:0};const a=arenaPlatformPull(h,p,10),b=arenaPlatformPull(h,{...p,mass:40},10),c=arenaPlatformPull(h,p,10,true);assert.ok(Math.abs(a.x/b.x-40/15)<1e-8);assert.ok(Math.abs(c.x/a.x-.1)<1e-8)});

test('local field ends at five core radii, without a minimum long-range radius',()=>{const h=makeHole(0,0,10,0);h.r=14;h.age=1;assert.ok(arenaHoleField(h,55,0,10).x<0);assert.equal(arenaHoleField(h,70,0,10).x,0);assert.equal(arenaHoleField(h,80,0,10).x,0);h.r=2;assert.equal(arenaHoleField(h,20,0,10).x,0)});
test('platform range is measured at the capsule surface',()=>{const h=makeHole(0,0,10,0);h.r=14;h.age=1;const p={x:100,y:0,half:20,rad:10,mass:15,angle:0};assert.equal(arenaPlatformPull(h,p,10).x,0);assert.ok(arenaPlatformPull(h,{...p,x:65},10).x<0);assert.equal(arenaPlatformPull(h,{...p,x:180},10).x,0)});
test('field fades smoothly to zero at its edge',()=>{const h=makeHole(0,0,10,0);h.r=14;h.age=1;const near=Math.abs(arenaHoleField(h,35,0,10).x),edge=Math.abs(arenaHoleField(h,69,0,10).x);assert.ok(edge>0&&edge<near*.01)});

test('field activation and edge use continuous quintic transitions',()=>{const h=makeHole(0,0,10,0);h.r=14;assert.equal(arenaHoleField(h,35,0,10).x,0);h.age=.15;const early=Math.abs(arenaHoleField(h,35,0,10).x);h.age=1;assert.ok(early>0&&early<Math.abs(arenaHoleField(h,35,0,10).x));assert.equal(fieldEase(0),0);assert.equal(fieldEase(1),1);assert.ok(fieldEase(.01)<.00002&&1-fieldEase(.99)<.00002)});
