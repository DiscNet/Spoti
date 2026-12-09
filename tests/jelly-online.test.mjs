import test from 'node:test';
import assert from 'node:assert/strict';
import {roomCode,normalizeCode,validCode,cleanLobby,cleanInput,OnlineRoom} from '../jelly/online.js';
const valid={color:3,team:2,loadout:[3,16,24],ready:true};
test('room IDs normalize without allowing short or invalid codes',()=>{
 assert.equal(normalizeCode('012-345'),'012345');
 assert.equal(validCode('012345'),true);
 assert.equal(validCode('1234'),false);
 assert.equal(validCode('12AB56'),false);
});
test('lobby accepts only implemented unique abilities and valid player indexes',()=>{
 assert.deepEqual(cleanLobby(valid),valid);
 assert.equal(cleanLobby({...valid,color:99}),null);
 assert.equal(cleanLobby({...valid,team:-1}),null);
 assert.deepEqual(cleanLobby({...valid,loadout:[3,3,null]}).loadout,[3,3,null]);
 assert.deepEqual(cleanLobby({...valid,loadout:[24,24,24]}).loadout,[24,24,24]);
 assert.deepEqual(cleanLobby({...valid,loadout:[29,29,29]}).loadout,[29,29,29]);
 assert.equal(cleanLobby({...valid,loadout:[99,null,null]}),null);
 assert.deepEqual(cleanLobby({...valid,loadout:[14,14,14]}).loadout,[14,14,14]);
 assert.deepEqual(cleanLobby({...valid,loadout:[14,3,14]}).loadout,[14,3,14]);
 assert.deepEqual(cleanLobby({...valid,loadout:[26,14,3]}).loadout,[26,14,3]);
 assert.deepEqual(cleanLobby({...valid,loadout:[29,14,3]}).loadout,[29,14,3]);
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
 assert.deepEqual(packet,{v:2,t:'input',input:{jump:true},seq:1});
 r.close();
 assert.equal(r.connected,false);
});

test('room generation uses six digits including leading zeros',()=>{
 for(let i=0;i<100;i++)assert.match(roomCode(),/^\d{6}$/);
});
test('realtime packets use the separate channel and skip buffered traffic',()=>{
 const r=new OnlineRoom({});r.connected=true;
 let sent=[];r.conn={open:true,bufferSize:0,send:m=>sent.push(['control',m])};
 r.fast={open:true,bufferSize:0,send:m=>sent.push(['fast',m])};
 assert.equal(r.send('input',{input:{jump:true}},true),true);
 assert.equal(r.send('setup',{phase:2}),true);
 assert.deepEqual(sent.map(([kind])=>kind),['fast','control']);
 r.fast.bufferSize=1;assert.equal(r.send('snapshot',{},true),false);r.close();
});
test('outdated realtime packets cannot replace newer state',()=>{
 const seen=[];const r=new OnlineRoom({message:m=>seen.push(m.seq)});
 for(const seq of [3,2,3,4])r.receive({v:2,t:'snapshot',seq});
 assert.deepEqual(seen,[3,4]);r.close();
});
test('a transport interruption retains the room and enters recovery',()=>{
 let interrupted=0;const r=new OnlineRoom({interrupted:()=>interrupted++});
 r.role='host';r.code='012345';r.remoteId='guest';r.recover(r.generation);
 assert.equal(r.recovering,true);assert.equal(r.code,'012345');assert.equal(r.remoteId,'guest');assert.equal(interrupted,1);
 r.recover(r.generation);assert.equal(interrupted,1);r.close();
});
