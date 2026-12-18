import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tiktokUrl,normalizeTikTok,tiktokDownloadEndpoint} from '../api/tiktok.js';
test('validates shared TikTok links',()=>{assert.equal(tiktokUrl('https://vt.tiktok.com/ZSsjTUcDT/?foo=bar'),'https://vt.tiktok.com/ZSsjTUcDT/');assert.throws(()=>tiktokUrl('https://example.com/a'));});
test('normalizes video, audio and slides from hypothetical response',()=>{
 const x=normalizeTikTok({status:true,resultado:{titulo:'Example',video:'/files/clip.mp4',audio:'/files/clip.mp3',slides:['/files/a.jpg','/files/b.png']}},'test-secret');
 assert.deepEqual(x.items.map(i=>i.type),['video','image','image']);assert.equal(x.audio,'https://api.okarunsystem.com.br/files/clip.mp3');
});
test('rejects secret-bearing and off-domain URLs',()=>{assert.equal(normalizeTikTok({video:'https://example.com/a.mp4'},'secret'),null);assert.equal(normalizeTikTok({video:'/file.mp4?apikey=secret'},'secret'),null);});
test('handles generic audio result',()=>{assert.equal(normalizeTikTok({data:{url:'/temp/audio'}},'secret','audio').audio,'https://api.okarunsystem.com.br/temp/audio')});

test('uses documented Okarun TikTok V4 GET endpoint and explicit V2 fallback',()=>{
 const post='https://www.tiktok.com/@example/video/1234567890123456789';
 const video=tiktokDownloadEndpoint(post,'fixture-key');
 assert.equal(video.origin,'https://api.okarunsystem.com.br');
 assert.equal(video.pathname,'/api/download/tiktok/v4');
 assert.equal(video.searchParams.get('url'),post);
 assert.equal(video.searchParams.get('apikey'),'fixture-key');
 assert.equal(video.searchParams.has('type'),false);
 assert.equal(tiktokDownloadEndpoint(post,'fixture-key','audio').searchParams.get('type'),null);
 assert.equal(tiktokDownloadEndpoint(post,'fixture-key','audio','v2').searchParams.get('type'),'audio');
 assert.throws(()=>tiktokDownloadEndpoint(post,'fixture-key','unknown'));
});
test('normalizes V2 Portuguese metadata and temporary media without confusing source URL or thumbnail with file',()=>{
 const data={status:true,url:'https://www.tiktok.com/@example/video/1234567890123456789',tipo:'video',midias:[{tipo:'video',url:'https://api.okarunsystem.com.br/temp/tiktok/example.mp4'}],fonte:'yt-dlp',legenda:'Publicação de teste',duracao:66,autor:'1234567890',miniatura:'https://p16-common-sign.tiktokcdn.com/example.jpg'};
 const result=normalizeTikTok(data,'fixture-key');
 assert.deepEqual(result,{title:'Publicação de teste',items:[{type:'video',url:'https://api.okarunsystem.com.br/temp/tiktok/example.mp4'}],audio:null,duration:66});
 assert.deepEqual(normalizeTikTok({status:true,tipo:'audio',midias:[{tipo:'audio',url:'/temp/tiktok/example.mp3'}]},'fixture-key','audio').audio,'https://api.okarunsystem.com.br/temp/tiktok/example.mp3');
 assert.deepEqual(normalizeTikTok({status:true,tipo:'slides',midias:[{tipo:'imagem',url:'/temp/tiktok/one.jpg'},{tipo:'imagem',url:'/temp/tiktok/two.png'}]},'fixture-key').items.map(i=>i.type),['image','image']);
});
