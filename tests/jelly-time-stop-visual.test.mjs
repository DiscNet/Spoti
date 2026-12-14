import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timeStopFrame,temporalProtected,drawTimeStopNegative,chargeAuraFrame,drawTimeChargeAura} from '../jelly/time-stop-visual.js';
import {readActionState} from '../jelly/actions.js';
const stop={seat:0,team:2,remaining:10,center:{x:240,y:320}};
test('radial inversion expands from cast location to cover the full viewport',()=>{
 const a=timeStopFrame(stop,1280,720),b=timeStopFrame({...stop,remaining:9.8},1280,720),c=timeStopFrame({...stop,remaining:9.5},1280,720);
 assert.equal(a.x,240);assert.equal(a.y,320);assert.ok(a.radius<b.radius&&b.radius<c.radius);assert.equal(c.radius,c.coverage);
 assert.ok(c.radius>Math.hypot(1040,400));assert.ok(c.opacity>.99);
 const end=timeStopFrame({...stop,remaining:.05},1280,720);assert.ok(end.opacity<c.opacity);
 assert.equal(timeStopFrame({...stop,remaining:0},1280,720),null);
});
test('reduced motion uses static low contrast and invalid centers safely fall back',()=>{
 const f=timeStopFrame({...stop,center:{x:NaN,y:Infinity}},1024,512,{x:800,y:120},true);
 assert.equal(f.x,800);assert.equal(f.y,120);assert.equal(f.radius,f.coverage);assert.equal(f.opacity,1);
 assert.equal(timeStopFrame({...stop,remaining:NaN},1024,512),null);
});
test('only protected visible characters are restored, no circular masks',()=>{
 for(const b of [{seat:0},{seat:1,team:{id:2}}])assert.equal(temporalProtected(stop,b),true);
 for(const b of [{seat:1,team:{id:1}},{seat:0,eliminated:true},{seat:0,blink:.5},{seat:0,hiddenTime:1}])assert.equal(temporalProtected(stop,b),false);
});
test('negative pass clips only the expanding sphere and restores canvas state',()=>{
 const calls=[],g={save(){calls.push('save')},restore(){calls.push('restore')},beginPath(){calls.push('path')},arc(...p){calls.push(['arc',...p])},clip(){calls.push('clip')},fillRect(...p){calls.push([this.globalCompositeOperation,this.fillStyle,this.globalAlpha,...p])}};
 const f=timeStopFrame(stop,1280,720);assert.equal(drawTimeStopNegative(g,f,1280,720),true);assert.ok(calls.includes('clip'));assert.deepEqual(calls.at(-2).slice(0,2),['difference','#fff']);assert.equal(calls.at(-1),'restore');
 calls.length=0;drawTimeStopNegative(g,timeStopFrame({...stop,remaining:8},1280,720),1280,720);assert.ok(!calls.includes('clip'));
});
test('network stop data is bounded before rendering',()=>{
 const state={items:[],effects:[],stop:{...stop,remaining:8,center:{x:NaN,y:0}}};
 const cleaned=readActionState(state).stop;assert.equal(cleaned.remaining,8);assert.ok(!cleaned.center);
 assert.equal(readActionState({...state,stop:{...stop,remaining:Infinity}}).stop,null);
});
test('postprocessing occurs before protected sprite pass and HUD',()=>{
 const app=readFileSync(new URL('../jelly/app.js',import.meta.url),'utf8');
 const art=readFileSync(new URL('../jelly/action-art.js',import.meta.url),'utf8');
 assert.ok(app.includes('if(drawTemporal(ctx,temporalWorld)){ctx.save();ctx.translate(shake.x,shake.y);for(const b of bodies)if(temporalProtected(actionState.stop,b))drawArenaPlayer(b)'));
 assert.ok(art.includes('drawTimeStopNegative'));assert.ok(!art.includes("g.clip('evenodd')"));
});

test('charging aura exists immediately, intensifies during charge and does not need sprites',()=>{
 const first=chargeAuraFrame(0,12),later=chargeAuraFrame(8,12);
 assert.ok(first.radius>24);assert.ok(later.radius>first.radius&&later.opacity>first.opacity);
 const calls=[],g={save(){},restore(){},createRadialGradient(){return{addColorStop(){}}},fillRect(){calls.push('glow')},beginPath(){},arc(){},stroke(){calls.push('arc')},ellipse(){},fill(){calls.push('particle')}};
 assert.equal(drawTimeChargeAura(g,{x:50,y:90},12,.1),true);
 assert.ok(calls.includes('glow')&&calls.includes('arc')&&calls.includes('particle'));
 assert.equal(drawTimeChargeAura(g,{x:NaN,y:90},12,1),false);
});

test('framebuffer inversion changes actual pixels at 2x resolution and preserves pixels outside the sphere',async()=>{
 const {createCanvas}=await import('@napi-rs/canvas');
 const canvas=createCanvas(320,200),g=canvas.getContext('2d');
 const sample=(x,y)=>Array.from(g.getImageData(x,y,1,1).data);
 const surface=(_source,w,h)=>createCanvas(w,h);
 g.fillStyle='#1264c8';g.fillRect(0,0,320,200);
 g.setTransform(2,0,0,2,0,0);g.globalAlpha=.15;
 drawTimeStopNegative(g,{x:80,y:50,radius:24,coverage:160,opacity:1},160,100,surface);
 assert.deepEqual(sample(160,100),[237,155,55,255]);
 assert.deepEqual(sample(5,5),[18,100,200,255]);
 assert.ok(Math.abs(g.globalAlpha-.15)<.01);
 g.globalAlpha=1;g.fillStyle='#1264c8';g.fillRect(0,0,160,100);
 drawTimeStopNegative(g,{x:80,y:50,radius:160,coverage:160,opacity:1},160,100,surface);
 assert.deepEqual(sample(5,5),[237,155,55,255]);
 assert.deepEqual(sample(315,195),[237,155,55,255]);
});
