import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeMp3} from '../mp3-encode.js';
for(const count of [1,2])test('encodes genuine MP3 '+count+' channel(s)',async()=>{
 const rate=44100,channels=Array.from({length:count},()=>Float32Array.from({length:rate},(_,i)=>.15*Math.sin(i*2*Math.PI*440/rate)));
 const blob=encodeMp3({channels,rate,bitrate:192});
 assert.equal(blob.type,'audio/mpeg');assert.ok(blob.size>10000&&blob.size<40000);
 const b=new Uint8Array(await blob.arrayBuffer());
 assert.notEqual(String.fromCharCode(...b.slice(0,4)),'RIFF');
 const sync=b[0]===255&&(b[1]&224)===224,tag=String.fromCharCode(...b.slice(0,3))==='ID3';
 assert.ok(sync||tag,'MPEG frame or ID3 signature');
});
test('rejects malformed PCM',()=>assert.throws(()=>encodeMp3({channels:[],rate:44100})));
