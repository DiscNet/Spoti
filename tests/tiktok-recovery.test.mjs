import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveTikTok} from '../api/tiktok.js';
import {sendTikTokSearch} from '../api/media-search.js';
test('TikTok retries unsupported JSON, network errors and malformed bodies',async()=>{
 const paths=[];
 const out=await resolveTikTok('https://vt.tiktok.com/abcdef/','fixture-key','media',async u=>{
  paths.push(u.pathname);
  if(paths.length===1)return Response.json({status:true,resultado:{}});
  if(paths.length===2)throw Error('timeout');
  if(paths.length===3)return new Response('bad');
  return Response.json({resultado:{play:'https://v.tiktokcdn.com/content.mp4'}});
 });
 assert.equal(out.items[0].type,'video');assert.equal(paths.length,4);
});
test('search uses alternative route and preserves long IDs',async()=>{
 const out=await sendTikTokSearch({json:x=>x},'demo','fixture-key',async u=>u.pathname==='/download/tiktoksearch'?new Response('{"resultado":[{"id":1234567890123456789,"autor":"example"}]}'):Response.json([]));
 assert.ok(out.items[0].url.endsWith('1234567890123456789'));
});
test('rate limits stop retries',async()=>{
 let n=0;await assert.rejects(resolveTikTok('https://vt.tiktok.com/abcdef/','fixture-key','media',async()=>{n++;return new Response('',{status:429})}));assert.equal(n,1);
});