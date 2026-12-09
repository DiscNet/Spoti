import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {MAGNET,magnetPick,magnetFollow,magnetPose} from '../jelly/magnet.js';
import {beginAbilityTick,chargeAbilitySlot,abilityInProgress} from '../jelly/ability-slots.js';
import {cleanLobby} from '../jelly/online.js';
test('magnet chooses visible front entities only',()=>{const p={x:10,y:0},back={x:-1,y:0},far={x:200,y:0};assert.equal(magnetPick({x:0,y:0},0,[{object:back},{object:far},{object:p}],2).object,p);assert.equal(magnetPick({x:0,y:0},0,[{object:p}],2,()=>true),null)});
test('held entities are not selected twice',()=>assert.equal(magnetPick({x:0,y:0},0,[{object:{x:1,y:0,magnetOwner:0}}],2),null));
test('arcade position smoothing stays between endpoints',()=>{const p=magnetFollow({x:0,y:0},{x:20,y:10},1/60);assert.ok(p.x>0&&p.x<20);assert.equal(p.y,p.x/2)});
test('magnet loadout duplicates keep independent cooldowns',()=>{const b={loadout:[18,18,18],slotCooldowns:[0,0,0],slotHeld:[]};beginAbilityTick(b,[false,true,false],1/60);b.magnetPhase='pull';assert.equal(abilityInProgress(b),true);chargeAbilitySlot(b,18,MAGNET.cooldown);assert.deepEqual(b.slotCooldowns,[0,5,0]);assert.deepEqual(cleanLobby({color:0,team:0,loadout:[18,18,18],ready:true}).loadout,[18,18,18]);});
test('all selected sprite crops fit bundled PNG and retain original proportions',()=>{const png=readFileSync(new URL('../jelly/assets/magnet-compact.png',import.meta.url));assert.equal(png.readUInt32BE(16),321);assert.equal(png.readUInt32BE(20),89);for(const [p,t] of [['enter',0],['enter',.1],['pull',0],['overload',0],['spent',0]]){const [x,y,w,h,ow,oh]=magnetPose(p,t);assert.ok(x>=0&&y>=0&&x+w<=321&&y+h<=89);assert.ok(Math.abs(w/h-ow/oh)<.02)}});
