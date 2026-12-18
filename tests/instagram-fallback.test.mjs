import test from 'node:test';
import assert from 'node:assert/strict';
import {instagramUrl, normalizeInstagram, normalizeZeroTwo, resolveInstagram, resolveInstagramStories, instagramStoriesUsername, instagramRequestURL, instagramReelCandidates} from '../api/instagram.js';
import {downloadTicket, verifyTicket} from '../lib/media-download.js';

const post='https://www.instagram.com/reel/CZIV8TyBbTA/';
const photoPost='https://www.instagram.com/p/DEADBEEF123/';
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

test('keeps Okarun primary for photo posts without calling ZeroTwo',async()=>{
 const called=[];
 const fetcher=async endpoint=>{
  called.push(new URL(endpoint));
  return json({status:true,midias:[{tipo:'video',url:source}]});
 };
 const resolved=await resolveInstagram(photoPost,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher});
 assert.equal(resolved.provider,'okarun');
 assert.equal(called.length,1);
 assert.equal(called[0].hostname,'api.okarunsystem.com.br');
 assert.equal(called[0].searchParams.get('url'),photoPost);
});

test('falls back to ZeroTwo on HTTP errors or unsupported primary results',async()=>{
 for(const primary of [new Response('unavailable',{status:503}),json({status:false,midias:[]})]){
  const called=[];
  const fetcher=async endpoint=>{
   const u=new URL(endpoint);called.push(u);
   return called.length===1?primary:json({status:true,resultado:{video:'https://zero-two-apis.store/media/clip.mp4'}});
  };
  const r=await resolveInstagram(photoPost,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher});
  assert.equal(r.provider,'zero-two');
  assert.equal(r.result.items[0].type,'video');
  assert.equal(called.length,2);
  assert.equal(called[1].origin,'https://zero-two-apis.store');
  assert.equal(called[1].pathname,'/api/instagram');
  assert.equal(called[1].searchParams.get('apikey'),'secondary-key');
  assert.equal(called[1].searchParams.get('url'),photoPost);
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


test('tries ZeroTwo direct downloader only after both preceding providers fail',async()=>{
 const calls=[];
 const fetcher=async endpoint=>{
  const url=new URL(endpoint);calls.push(url.pathname);
  return calls.length===3?json({status:true,resultado:{download_url:'https://zero-two-apis.store/files/story.mp4'}}):json({status:false});
 };
 const r=await resolveInstagram(photoPost,{okarunKey:'primary-fixture-secret',zeroKey:'backup-fixture-secret',fetcher});
 assert.equal(r.provider,'zero-two-dl');
 assert.deepEqual(calls,['/api/dl/instagram','/api/instagram','/api/dl/instagram']);
 assert.equal(r.result.items.length,1);
});
test('does not call backup downloader when ZeroTwo generic endpoint succeeds',async()=>{
 const calls=[];
 const r=await resolveInstagram(post,{zeroKey:'two',fetcher:async endpoint=>{
  calls.push(new URL(endpoint).pathname);
  return json({status:true,resultado:{video:source}});
 }});
 assert.equal(r.provider,'zero-two');
 assert.deepEqual(calls,['/api/instagram']);
});

test('validates public Stories user names and supported story URLs',()=>{
 assert.equal(instagramStoriesUsername('@nana.oii'),'nana.oii');
 assert.equal(instagramStoriesUsername('https://www.instagram.com/stories/nana.oii/123456/?utm_source=test'),'nana.oii');
 assert.equal(instagramStoriesUsername('https://www.instagram.com/nana.oii/'),'nana.oii');
 for(const bad of ['https://evil.test/stories/name/123','../../etc','name..bad','@','private/extra','https://www.instagram.com/reel/xyz/'])assert.throws(()=>instagramStoriesUsername(bad),bad);
});
test('uses ZeroTwo stories route with only username and private API key',async()=>{
 const calls=[];
 const r=await resolveInstagramStories('nana.oii',{zeroKey:'stories-key',fetcher:async endpoint=>{
  calls.push(new URL(endpoint));
  return json({status:true,resultado:{stories:[
   {type:'video',media_url:'https://cdninstagram.com/a.mp4'},
   {type:'image',media_url:'https://cdninstagram.com/b.jpg'}
  ]}});
 }});
 assert.equal(r.provider,'zero-two-stories');
 assert.equal(r.result.title,'Stories de @nana.oii');
 assert.deepEqual(r.result.items.map(x=>x.type),['video','image']);
 assert.equal(calls.length,1);
 assert.equal(calls[0].pathname,'/api/instagram/stories');
 assert.equal(calls[0].searchParams.get('username'),'nana.oii');
 assert.equal(calls[0].searchParams.get('apikey'),'stories-key');
 assert.ok(r.result.items.every(x=>!x.url.includes('stories-key')));
});
test('does not return unusable or credential-bearing story media',async()=>{
 const result=await resolveInstagramStories('nana.oii',{zeroKey:'key',fetcher:async()=>json({
  status:true,resultado:{stories:[{url:'https://evil.test/bad.mp4'},{url:'https://zero-two-apis.store/api/instagram/stories?apikey=key'}]}
 })});
 assert.equal(result.result,null);
});
test('Instagram UI prepares usernames and preserves Reel URLs',async()=>{
 const {readFileSync}=await import('node:fs');
 const tool=readFileSync(new URL('../tools.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(tool,/const isUsername=\/\^@\?\[A-Za-z0-9\._\]\{1,30\}\$\/\.test\(trimmed\)/);
 assert.match(tool,/requestBody=isUsername\?\{username:/);
 assert.match(html,/id="insta-url" type="text"/);
 assert.match(html,/@usuário para Stories/);
});

test('parses the observed ZeroTwo resultados.data.video response',()=>{
 const data={status:true,resultados:{data:{media_type:'video',thumb:['https://scontent.cdninstagram.com/cover.jpg'],video:'https://scontent.cdninstagram.com/video.mp4',images:[],title:'Reel',source:'Instagram'}}};
 const normalized=normalizeZeroTwo(data,'secret-for-test',post);
 assert.equal(normalized?.items?.length,1);
 assert.equal(normalized.items[0].type,'video');
 assert.equal(normalized.items[0].url,'https://scontent.cdninstagram.com/video.mp4');
});

test('Reels prioritize Okarun over ZeroTwo for Instagram media',async()=>{
 const calls=[];
 const fetcher=async endpoint=>{
  calls.push(new URL(endpoint).hostname);
  return json({status:true,resultados:{data:{media_type:'video',video:source}}});
 };
 const resolved=await resolveInstagram(post,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher});
 assert.equal(resolved.provider,'okarun');
 assert.deepEqual(calls,['api.okarunsystem.com.br']);
});
test('Reels do not return media if both Okarun and ZeroTwo fail',async()=>{
 const calls=[];
 const fetcher=async endpoint=>{
  calls.push(new URL(endpoint).hostname);
  return new Response('unavailable',{status:502});
 };
 const resolved=await resolveInstagram(post,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher});
 assert.equal(resolved.result,null);
 assert.deepEqual(calls,[...Array(3).fill('api.okarunsystem.com.br'),...Array(3).fill('zero-two-apis.store')]);
});

test('Reels prioritize the documented resultados.data.video above generic media',()=>{
 const actual='https://scontent.cdninstagram.com/reel-with-audio.mp4';
 const payload={status:true,resultados:{data:{media_type:'video',video:actual,images:['https://scontent.cdninstagram.com/still.jpg'],thumb:['https://scontent.cdninstagram.com/preview.jpg'],url:'https://scontent.cdninstagram.com/another.mp4'}}};
 const normalized=normalizeZeroTwo(payload,'some-realistic-test-secret',post);
 assert.deepEqual(normalized.items.map(x=>x.url),[actual]);
 assert.deepEqual(normalized.items.map(x=>x.type),['video']);
});

test('ZeroTwo Reel response without a usable video triggers no silent fallback',async()=>{
 const calls=[];
 const r=await resolveInstagram(post,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher:async endpoint=>{
  calls.push(new URL(endpoint).hostname);
  return json({status:true,resultados:{data:{media_type:'video',thumb:['https://scontent.cdninstagram.com/cover.jpg'],images:[]}}});
 }});
 assert.equal(r.result,null);
 assert.deepEqual(calls,[...Array(3).fill('api.okarunsystem.com.br'),...Array(3).fill('zero-two-apis.store')]);
});

test('passes the full supplied Reel URL with gwpx to Okarun first',async()=>{
 const shared='https://www.instagram.com/reel/Dezoh6nJ4fY/?gwpx=MThnemkyM2JqamVxZQ==';
 assert.equal(instagramRequestURL(shared),shared);
 assert.equal(instagramRequestURL(shared+'&utm_source=copy'),shared+'&utm_source=copy');
 assert.equal(instagramRequestURL('https://www.instagram.com/p/ABC123/'), 'https://www.instagram.com/p/ABC123/');
 assert.throws(()=>instagramRequestURL('https://www.instagram.com.evil.test/reel/Dezoh6nJ4fY/?gwpx=a'));
 const endpoints=[];
 const response=await resolveInstagram(instagramRequestURL(shared),{zeroKey:'test-secret-for-audio',okarunKey:'test-secret-for-backup',fetcher:async endpoint=>{
  endpoints.push(new URL(endpoint));
  return json({status:true,resultados:{data:{media_type:'video',video:source}}});
 }});
 assert.equal(response.provider,'okarun');
 assert.equal(response.result.items[0].url,source);
 assert.equal(endpoints.length,1);
 assert.equal(endpoints[0].pathname,'/api/dl/instagram');
 assert.equal(endpoints[0].searchParams.get('url'),shared);
});


test('retains original gwpx link first and retries Okarun with fqnt then canonical',async()=>{
 const original='https://www.instagram.com/reel/Dezoh6nJ4fY/?gwpx=MThnemkyM2JqamVxZQ==';
 const candidates=instagramReelCandidates(original);
 assert.equal(candidates.length,3);
 assert.equal(candidates[0],original);
 assert.equal(new URL(candidates[1]).searchParams.get('fqnt'),'MThnemkyM2JqamVxZQ==');
 assert.equal(new URL(candidates[1]).searchParams.has('gwpx'),false);
 assert.equal(candidates[2],'https://www.instagram.com/reel/Dezoh6nJ4fY/');
 const calls=[];
 const fetcher=async endpoint=>{
  const u=new URL(endpoint);calls.push(u);
  return calls.length===1?new Response('backend error',{status:500}):
   json({status:true,resultados:{data:{media_type:'video',video:source}}});
 };
 const resolved=await resolveInstagram(original,{zeroKey:'test-secret',okarunKey:'primary-secret',fetcher});
 assert.equal(resolved.provider,'okarun');
 assert.equal(resolved.result.items[0].url,source);
 assert.equal(calls.length,2);
 assert.ok(calls.every(u=>u.pathname==='/api/dl/instagram'));
 assert.ok(calls.every(u=>u.hostname==='api.okarunsystem.com.br'));
 assert.equal(calls[0].searchParams.get('url'),original);
 assert.equal(calls[1].searchParams.get('url'),candidates[1]);
});

test('retries canonical Reel URL if gwpx/fqnt forms both return HTTP 500',async()=>{
 const original='https://www.instagram.com/reel/Dezoh6nJ4fY/?gwpx=exampleValue';
 const calls=[];
 const resolved=await resolveInstagram(original,{zeroKey:'test-secret',fetcher:async endpoint=>{
  calls.push(new URL(endpoint).searchParams.get('url'));
  return calls.length<3?new Response('',{status:500}):
   json({status:true,resultados:{data:{video:source}}});
 }});
 assert.equal(resolved.provider,'okarun');
 assert.deepEqual(calls,instagramReelCandidates(original));
});

test('both Okarun and ZeroTwo failing report upstream HTTP 500 without using the muted generic downloader',async()=>{
 const seen=[];
 const original='https://www.instagram.com/reel/Dezoh6nJ4fY/?gwpx=exampleValue';
 const resolved=await resolveInstagram(original,{zeroKey:'test-secret',okarunKey:'primary-secret',fetcher:async endpoint=>{
  seen.push(new URL(endpoint).hostname);
  return new Response('',{status:500});
 }});
 assert.equal(resolved.result,null);
 assert.equal(resolved.upstreamStatus,500);
 assert.deepEqual(seen,[...Array(3).fill('api.okarunsystem.com.br'),...Array(3).fill('zero-two-apis.store')]);
});

test('rate-limited ZeroTwo stops before alternate URL retries',async()=>{
 const seen=[];
 const r=await resolveInstagram('https://www.instagram.com/reel/Dezoh6nJ4fY/?gwpx=exampleValue',{zeroKey:'test-secret',fetcher:async endpoint=>{
  seen.push(new URL(endpoint).href);
  return new Response('',{status:429});
 }});
 assert.equal(r.rateLimited,true);
 assert.equal(seen.length,1);
});


test('Okarun direct /api/dl/instagram is first for video Reels and accepts the native midias response',async()=>{
 const seen=[];
 const reel='https://www.instagram.com/reel/Dezoh6nJ4fY/?gwpx=MThnemkyM2JqamVxZQ==';
 const response=await resolveInstagram(reel,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher:async endpoint=>{
  seen.push(new URL(endpoint));
  return json({status:true,midias:[{tipo:'video',url:'https://api.okarunsystem.com.br/temp/instagram/audio-video.mp4',nome:'reel.mp4'}]});
 }});
 assert.equal(response.provider,'okarun');
 assert.equal(response.result.items[0].type,'video');
 assert.equal(response.result.items[0].url,'https://api.okarunsystem.com.br/temp/instagram/audio-video.mp4');
 assert.equal(response.result.items[0].name,'reel.mp4');
 assert.deepEqual(seen.map(x=>x.pathname),['/api/dl/instagram']);
 assert.equal(seen[0].searchParams.get('url'),reel);
});

test('Okarun accepts supported nested responses and falls back to ZeroTwo when unavailable',async()=>{
 const seen=[];
 const response=await resolveInstagram(post,{okarunKey:'primary-key',zeroKey:'secondary-key',fetcher:async endpoint=>{
  const u=new URL(endpoint);seen.push(u.hostname);
  return u.hostname==='api.okarunsystem.com.br'
   ?new Response('unavailable',{status:502})
   :json({status:true,resultados:{data:{media_type:'video',video:source}}});
 }});
 assert.equal(response.provider,'zero-two');
 assert.equal(response.result.items[0].url,source);
 assert.deepEqual(seen,[...Array(3).fill('api.okarunsystem.com.br'),'zero-two-apis.store']);
});

test('Okarun generic response parser supports resultado.data.video without requiring midias',async()=>{
 const r=await resolveInstagram(post,{okarunKey:'primary-key',fetcher:async()=>json({
  status:true,resultado:{data:{media_type:'video',video:source}}
 })});
 assert.equal(r.provider,'okarun');
 assert.equal(r.result.video,source);
});
