import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadEndpoint,normalizeDownload} from '../lib/download-docs.js';
import {downloadTicket,verifyTicket} from '../lib/media-download.js';
const key='fixture-okarun-key',secret='fictional-signing-key';
const signer=(p,u,k,n,o)=>downloadTicket(p,u,k,n,{...o,key:secret,now:1000});
test('updated Okarun catalogue uses explicit paths and parameter names',()=>{
 const options=[
 ['instagram','https://www.instagram.com/reel/Example123/','/api/dl/instagram'],
 ['tiktok','https://www.tiktok.com/@example/video/123456789','/api/download/tiktok/v4'],
 ['youtube-video','https://youtu.be/abcdefghijk','/api/dl/ytvideo4'],
 ['youtube-audio','https://youtu.be/abcdefghijk','/api/dl/ytaudio'],
 ['facebook','https://www.facebook.com/reel/123456','/api/facebook'],
 ['twitter','https://x.com/example/status/123456','/api/dl/twitter2'],
 ['kwai','https://www.kwai.com/video/example','/api/kwai/video'],
 ['soundcloud','https://soundcloud.com/example/track','/api/soundcloud'],
 ['pinterest','https://www.pinterest.com/pin/123456','/api/pinterest_mp4']];
 for(const [action,url,path] of options){const endpoint=downloadEndpoint(action,{url},key);assert.equal(endpoint.pathname,path);assert.equal(endpoint.origin,'https://api.okarunsystem.com.br');assert.equal(endpoint.searchParams.get('apikey'),key);}
 assert.equal(downloadEndpoint('instagram',{url:options[0][1]},key).searchParams.get('type'),'all');
 assert.equal(downloadEndpoint('tiktok-search',{q:'example'},key).searchParams.get('q'),'example');
 assert.equal(downloadEndpoint('youtube-search',{q:'example'},key).pathname,'/youtube/pesquisar');
 assert.throws(()=>downloadEndpoint('facebook',{url:'https://example.net/video'},key));
 assert.throws(()=>downloadEndpoint('twitter',{url:'https://x.com/example'},key));
 assert.throws(()=>downloadEndpoint('constructor',{url:options[0][1]},key));
});
test('Portuguese result: signed five-minute Vimo media links, no remote credentials',()=>{
 const items=normalizeDownload('tiktok',{status:true,url:'https://www.tiktok.com/@example/video/123456789',midias:[{tipo:'video',url:'/temp/tiktok/test.mp4'},{tipo:'imagem',url:'/temp/tiktok/test.webp'},{tipo:'audio',url:'/temp/tiktok/ex.mp3'}],thumbnail:'/temp/thumbnail.jpg'},key,signer);
 assert.deepEqual(items.map(x=>x.type),['video','image','audio']);
 const u=new URL(items[0].download);assert.equal(u.origin,'https://www.vimobr.space');assert.equal(u.pathname,'/api/download');
 const token=u.searchParams.get('ticket');
 assert.equal(verifyTicket(token,'download',{key:secret,now:1000}).expires,301000);
 assert.equal(verifyTicket(token,'download',{key:secret,now:301000}),null);
 assert.deepEqual(normalizeDownload('soundcloud',{audio:'https://evil.example/audio.mp3'},key,signer),[]);
 assert.deepEqual(normalizeDownload('youtube-audio',{video:'/temp/test.mp4'},key,signer),[]);
 assert.deepEqual(normalizeDownload('instagram',{status:false,midias:[{tipo:'video',url:'/temp/a.mp4'}]},key,signer),[]);
 assert.deepEqual(normalizeDownload('instagram',{video:'/temp/a.mp4?apikey='+key},key,signer),[]);
});
