import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tiktokUrl,normalizeTikTok} from '../api/tiktok.js';
test('validates shared TikTok links',()=>{assert.equal(tiktokUrl('https://vt.tiktok.com/ZSsjTUcDT/?foo=bar'),'https://vt.tiktok.com/ZSsjTUcDT/');assert.throws(()=>tiktokUrl('https://example.com/a'));});
test('normalizes video, audio and slides from hypothetical response',()=>{
 const x=normalizeTikTok({status:true,resultado:{titulo:'Example',video:'/files/clip.mp4',audio:'/files/clip.mp3',slides:['/files/a.jpg','/files/b.png']}},'test-secret');
 assert.deepEqual(x.items.map(i=>i.type),['video','image','image']);assert.equal(x.audio,'https://api.okarunsystem.com.br/files/clip.mp3');
});
test('rejects secret-bearing and off-domain URLs',()=>{assert.equal(normalizeTikTok({video:'https://example.com/a.mp4'},'secret'),null);assert.equal(normalizeTikTok({video:'/file.mp4?apikey=secret'},'secret'),null);});
test('handles generic audio result',()=>{assert.equal(normalizeTikTok({data:{url:'/temp/audio'}},'secret','audio').audio,'https://api.okarunsystem.com.br/temp/audio')});
