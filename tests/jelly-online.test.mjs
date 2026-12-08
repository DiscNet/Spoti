import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCode,validCode,cleanLobby,cleanInput,OnlineRoom} from '../jelly/online.js';
const valid={color:3,team:2,loadout:[3,16,24],ready:true};
test('room IDs normalize without allowing short or invalid codes',()=>{
 assert.equal(normalizeCode('abcd-1234-abcd-1234'),'ABCD1234ABCD1234');
 assert.equal(validCode('ABCD1234ABCD1234'),true);
 assert.equal(validCode('ABCD1234'),false);
 assert.equal(validCode('ZZZZ1234ABCD1234'),false);
});
test('lobby accepts only implemented unique abilities and valid player indexes',()=>{
 assert.deepEqual(cleanLobby(valid),valid);
 assert.equal(cleanLobby({...valid,color:99}),null);
 assert.equal(cleanLobby({...valid,team:-1}),null);
 assert.equal(cleanLobby({...valid,loadout:[3,3,null]}),null);
 assert.equal(cleanLobby({...valid,loadout:[99,null,null]}),null);
 assert.equal(cleanLobby({...valid,loadout:[3,null,null]}).ready,true);
});
test('remote inputs are constrained to game input and canonical viewport',()=>{
 assert.equal(cleanInput({left:'true'}).left,false);
 assert.deepEqual(cleanInput({slots:[1,true,false]}).slots,[false,true,false]);
 assert.deepEqual(cleanInput({pointer:{x:9999,y:-1}}).pointer,{x:1280,y:0});
 assert.deepEqual(cleanInput({direction:{x:20,y:-20}}).direction,{x:1,y:-1});
 assert.deepEqual(cleanInput(null).slots,[false,false,false]);
});
test('connection envelope and backpressure',()=>{
 const r=new OnlineRoom({});
 assert.equal(r.send('input'),false);
 let packet;
 r.connected=true;
 r.conn={open:true,bufferSize:3,send:m=>{packet=m}};
 assert.equal(r.send('input',{},true),false);
 assert.equal(packet,undefined);
 r.conn.bufferSize=0;
 assert.equal(r.send('input',{input:{jump:true}}),true);
 assert.deepEqual(packet,{v:1,t:'input',input:{jump:true}});
 r.close();
 assert.equal(r.connected,false);
});
