import test from 'node:test';
import assert from 'node:assert/strict';
import {instagramUrl, normalizeInstagram, normalizeZeroTwo, resolveInstagram} from '../api/instagram.js';
import {downloadTicket, verifyTicket} from '../lib/media-download.js';

const post='https://www.instagram.com/reel/CZIV8TyBbTA/';
const json=data=>new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
const source='https://scontent.cdninstagram.com/a.mp4';

test('canonicalizes an Instagram share link before passing to download providers',()=>{
 assert.equal(instagramUrl(post+'?utm_medium=copy_link'),post);
 assert.throws(()=>instagramUrl('https://instagram.com.evil.example/reel/CZIV8TyBbTA/'));
});

test('normalizes ZeroTwo nested downloads, carousels and images without leaking credentials',()=>{
 const r=normalizeZeroTwo({status:true,resultado:{midias:[
  {tipo:'video',url:source},
  {tipo:'imagem',url:'https://scontent.cdninstagram.com/b.jpg'}
 ]}},'fixture-key',post);
 assert.deepEqual(r.items.map(x=>x.type),['video','image']);
 assert.equal(r.items.length,2);
 assert.equal(normalizeZeroTwo({status:true,resultado:{download:'https://zero-two-apis.store/files/clip.mp4'}},'fixture-key',post).items[0].type,'video');
 assert.equal(normalizeZeroTwo({status:false,resultado:{url:source}},'fixture-key',post),null);
 assert.equal(normalizeZeroTwo({status:true,resultado:{url:'https://evil.example/media.mp4'}},'fixture-key',post),null);
 assert.equal(normalizeZeroTwo({status:true,resultado:{url:'https://zero-two-apis.store/api/instagram?apikey=fixture-key'}},'fixture-key',post),null);
});

test('keeps Okarun primary when it succeeds without calling ZeroTwo',async()=>{
 const called=[];
 const fetcher=async endpoint=>{
  called.push(new URL(endpoint));
  return json({status:true,midias:[{tipo:'video',url:source}]});
 };
 const resolved=await resolveInstagram(post,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher});
 assert.equal(resolved.provider,'okarun');
 assert.equal(called.length,1);
 assert.equal(called[0].hostname,'api.okarunsystem.com.br');
 assert.equal(called[0].searchParams.get('url'),post);
});

test('falls back to ZeroTwo on HTTP errors or unsupported primary results',async()=>{
 for(const primary of [new Response('unavailable',{status:503}),json({status:false,midias:[]})]){
  const called=[];
  const fetcher=async endpoint=>{
   const u=new URL(endpoint);called.push(u);
   return called.length===1?primary:json({status:true,resultado:{video:'https://zero-two-apis.store/media/clip.mp4'}});
  };
  const r=await resolveInstagram(post,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher});
  assert.equal(r.provider,'zero-two');
  assert.equal(r.result.items[0].type,'video');
  assert.equal(called.length,2);
  assert.equal(called[1].origin,'https://zero-two-apis.store');
  assert.equal(called[1].pathname,'/api/instagram');
  assert.equal(called[1].searchParams.get('apikey'),'secondary-key');
  assert.equal(called[1].searchParams.get('url'),post);
 }
});

test('works with ZeroTwo as sole configured provider',async()=>{
 const urls=[];
 const r=await resolveInstagram(post,{zeroKey:'secondary',fetcher:async endpoint=>{
  urls.push(new URL(endpoint));
  return json({status:true,resultado:[{type:'video',download_url:source}]});
 }});
 assert.equal(r.provider,'zero-two');
 assert.equal(urls.length,1);
});

test('signs ZeroTwo media downloads but never provider API or credential-bearing URLs',()=>{
 const options={key:'fixture-secret',now:1_000_000};
 const uri=downloadTicket('instagram','https://zero-two-apis.store/files/clip.mp4','video','insta.mp4',options);
 assert.ok(uri?.startsWith('/api/instagram?ticket='));
 assert.equal(verifyTicket(new URL(uri,'https://vimobr.space').searchParams.get('ticket'),'instagram',options).stem,'insta');
 assert.equal(downloadTicket('instagram','https://zero-two-apis.store/api/instagram?url=a','video','x',options),null);
 assert.equal(downloadTicket('instagram','https://zero-two-apis.store/files/a.mp4?apikey=secret','video','x',options),null);
});
