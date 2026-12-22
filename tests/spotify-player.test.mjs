import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../spoti.js',import.meta.url),'utf8');
const ticket='/api/spotify?stored=Test_Ticket-1';
function reader(fetch){
 const load=source.slice(source.indexOf('async function readStoredTrack'),source.indexOf('async function prepareTrack'));
 return runInNewContext(load+';readStoredTrack',{fetch,AbortSignal});
}

test('the player reads a single-use track once for local playback and download',async()=>{
 let reads=0;
 const read=reader(async(url,opts)=>{
  reads++;
  assert.equal(url,ticket);
  assert.equal(opts.redirect,'error');
  return new Response('ID3 fixture',{headers:{'content-type':'audio/mpeg'}});
 });
 const blob=await read(ticket);
 assert.equal(blob.type,'audio/mpeg');
 assert.equal(await blob.text(),'ID3 fixture');
 assert.equal(reads,1);
});

test('the player rejects external links, expired tickets and empty files',async()=>{
 let requests=0;
 const read=reader(async()=>{requests++;return new Response(null,{status:410});});
 await assert.rejects(read('https://example.org'+ticket));
 assert.equal(requests,0);
 await assert.rejects(read(ticket));
 await assert.rejects(reader(async()=>new Response('',{headers:{'content-type':'audio/mpeg'}}))(ticket));
});
