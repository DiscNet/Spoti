import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bratFramePlan,renderBratGif,GIF_MAX_BYTES} from '../server/brat-gif.js';
import {parseBratQuery} from '../server/brat-render.js';
// Read the GIF block structure, not arbitrary byte matches in compressed data.
function frames(bytes){
 let p=13,n=0;const delays=[];let delay=0;
 if(bytes[10]&128)p+=3*(2**((bytes[10]&7)+1));
 function blocks(){for(;;){const len=bytes[p++];if(!len)break;p+=len;if(p>bytes.length)throw Error('Truncated GIF')}}
 while(p<bytes.length){
  const tag=bytes[p++];
  if(tag===0x3b)return {n,delays};
  if(tag===0x21){const type=bytes[p++];if(type===0xf9)delay=bytes.readUInt16LE(p+2)*10;blocks()}
  else if(tag===0x2c){const packed=bytes[p+8];p+=9;if(packed&128)p+=3*(2**((packed&7)+1));p++;blocks();n++;delays.push(delay)}
  else throw Error('Invalid GIF block '+tag);
 }
 throw Error('Missing GIF trailer');
}
test('bounded frames reveal all words, and single-word text animates',()=>{
 assert.equal(bratFramePlan(100).length,12);assert.equal(bratFramePlan(100).at(-1).visible,100);
 assert.equal(bratFramePlan(1).length,4);assert.equal(bratFramePlan(1).at(-1).opacity,1);
});
test('BRAT GIF encodes multiple real frames at 512 pixels with final pause',async()=>{
 const gif=await renderBratGif(parseBratQuery({text:'vimo br 😡'}));
 assert.equal(gif.toString('ascii',0,6),'GIF89a');assert.equal(gif.readUInt16LE(6),512);assert.equal(gif.readUInt16LE(8),512);assert.ok(gif.length<GIF_MAX_BYTES);
 assert.deepEqual(frames(gif),{n:3,delays:[240,240,1500]});
});
test('single-word GIF is animated',async()=>{const gif=await renderBratGif(parseBratQuery({text:'oi',background:'black'}));assert.equal(frames(gif).n,4)});
test('GIF route uses shared authenticated handler and independent console',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/api/brat-gif'&&r.destination==='/api/brat?format=gif'));
 const api=read('api/brat.js');assert.ok(api.indexOf('await authorizeApiKey')<api.indexOf('await renderBratGif(options)'));
 assert.ok(read('docs.html').includes('id="brat-gif-form"'));assert.ok(read('docs.js').includes("mountBratConsole('brat-gif','/api/brat-gif','gif')"));
});
