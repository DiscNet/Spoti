import test from 'node:test';
import assert from 'node:assert/strict';
import {S3Client,PutObjectCommand} from '@aws-sdk/client-s3';
import handler from '../api/spotify.js';

const link='https://open.spotify.com/track/0vmFuEhyHR8SbOhDFq021Y';
const zero='zero-two-apis.store',okarun='api.okarunsystem.com.br';
const mp3=()=>new Response('ID3 test fixture',{headers:{'content-type':'audio/mpeg'}});
const cdn='https://rapid.spotifydown.app/v2?token=audio-token';
const zeroPayload=()=>Response.json({status:true,resultados:[{nome:'Faixa',artistas:['Artista'],duracao_ms:113465,
 audios:[{extension:'m4a',url:'https://example.com/file.m4a'},{extension:'mp3',url:cdn}]}]});

async function run(t,action,input,provider,{primary=true,staff=false,authenticated=true,storage=true}={}){
 const env={SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SERVER_KEY:'sb_secret_fixture',SUPABASE_ANON_KEY:'fixture',
  VIMO_ADMIN_IDS:'12345678-1234-4234-9234-123456789abc',OKARUN_API_KEY:primary?'test-okarun':'',ZERO_TWO_API_KEY:'test-zero',
  VIMO_DOWNLOAD_SECRET:'',R2_ACCOUNT_ID:'a'.repeat(32),R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',
  R2_BUCKET_NAME:'fixture',R2_PUBLIC_URL:'https://cdn.vimobr.space'};
 const prev={...process.env};
 Object.assign(process.env,env);
 t.after(()=>{for(const key of Object.keys(env))if(prev[key]===undefined)delete process.env[key];else process.env[key]=prev[key];});
 const calls=[],writes=[];
 t.mock.method(S3Client.prototype,'send',async command=>{
  if(command instanceof PutObjectCommand){if(!storage)throw Error('offline');writes.push(command.input);}
  return {};
 });
 t.mock.method(globalThis,'fetch',async(input,opts)=>{
  const url=new URL(input);
  if(url.host==='fixture.supabase.co')return Response.json(staff?{id:env.VIMO_ADMIN_IDS}:authenticated);
  calls.push(url);
  return provider(url,opts);
 });
 const params=action==='dl'?{url:input}:{q:input};
 const req=staff?{method:'POST',query:{action},body:params,headers:{host:'www.vimobr.space',origin:'https://www.vimobr.space','content-type':'application/json',authorization:'Bearer demo.test.token'}}:
  {method:'GET',headers:{},query:{action,...params,apikey:'vimo_'+'a'.repeat(64)}};
 const res={statusCode:200,setHeader(){},status(n){this.statusCode=n;return this},json(body){this.body=body}};
 await handler(req,res);
 assert.doesNotMatch(JSON.stringify(res.body),/test-zero|test-okarun|audio-token|rapid\.spotifydown|vimo_a{64}/);
 return {...res,calls,writes};
}

test('DL retries the canonical track on ZeroTwo after Okarun HTTP failure and stores a five-minute MP3',async t=>{
 const r=await run(t,'dl',link+'?si=abc',url=>url.host===okarun?new Response(null,{status:502}):url.host===zero?zeroPayload():mp3());
 assert.equal(r.statusCode,200);
 assert.deepEqual(r.calls.map(x=>x.host),[okarun,zero,'rapid.spotifydown.app']);
 assert.equal(r.calls[1].pathname,'/api/dl/spotify');
 assert.deepEqual(Object.fromEntries(r.calls[1].searchParams),{url:link,apikey:'test-zero'});
 assert.equal(r.calls[2].href,cdn);
 assert.equal(r.writes.length,1);
 assert.match(r.writes[0].Key,/^spotify-temp\/play\/.+\.mp3$/);
 assert.equal(r.body.artist,'Artista');
 assert.equal(r.body.durationLabel,'1:53');
 assert.equal(r.body.expiresIn,300);
 assert.equal(r.body.audio,r.body.download);
 assert.match(r.body.audio,/^https:\/\/www\.vimobr\.space\/api\/spotify\?stored=/);
});

test('staff PLAY retries search independently and uses the first matching track after an empty search',async t=>{
 const r=await run(t,'play','minha faixa',url=>{
  if(url.pathname==='/api/spotify/search')return Response.json({resultado:url.host===okarun?[]:[{id:link.split('/').pop(),nome:'Primeira',artistas:['Banda']}]});
  return url.host===okarun?Response.json({status:false}):mp3();
 },{staff:true});
 assert.equal(r.statusCode,200);
 assert.deepEqual(r.calls.map(u=>u.host),[okarun,zero,okarun,zero]);
 assert.deepEqual(Object.fromEntries(r.calls[1].searchParams),{q:'minha faixa',type:'track',limit:'5',apikey:'test-zero'});
 assert.equal(r.calls[3].searchParams.get('url'),link);
 assert.equal(r.body.link,link);
 assert.equal(r.body.title,'Primeira');
 assert.equal(r.body.artist,'Banda');
 assert.equal(r.writes.length,1);
});

test('PLAY retries when the primary CDN refuses the file',async t=>{
 const r=await run(t,'play',link,url=>url.host===zero?mp3():url.pathname==='/api/dl/spotify'?Response.json({resultado:{audio:'/temp/song.mp3'}}):new Response(null,{status:403}));
 assert.equal(r.statusCode,200);
 assert.deepEqual(r.calls.map(x=>x.host),[okarun,okarun,zero]);
 assert.equal(r.writes.length,1);
});

test('DL accepts valid direct audio without calling the fallback',async t=>{
 const r=await run(t,'dl',link,mp3);
 assert.equal(r.statusCode,200);
 assert.deepEqual(r.calls.map(x=>x.host),[okarun]);
});
test('ZeroTwo can serve PLAY alone, including a relative audio URL',async t=>{
 const r=await run(t,'play',link,url=>url.pathname==='/api/dl/spotify'?Response.json({resultado:{midias:[{tipo:'audio',url:'/temp/test.mp3'}]}}):mp3(),{primary:false});
 assert.equal(r.statusCode,200);
 assert.deepEqual(r.calls.map(x=>x.host),[zero,zero]);
 assert.equal(r.writes.length,1);
});
test('no upload on fake MP3 or an untrusted fallback URL',async t=>{
 const r=await run(t,'dl',link,url=>url.host===okarun?new Response('<html>',{headers:{'content-type':'audio/mpeg'}}):Response.json({resultado:{audio:'https://evil.example/test.mp3'}}));
 assert.equal(r.statusCode,502);
 assert.equal(r.writes.length,0);
 assert.deepEqual(r.calls.map(x=>x.host),[okarun,zero]);
});
test('storage failure does not repeat a successful download',async t=>{
 const r=await run(t,'dl',link,mp3,{storage:false});
 assert.equal(r.statusCode,503);
 assert.equal(r.calls.length,1);
});
test('revoked keys never reach providers',async t=>{
 const r=await run(t,'play',link,mp3,{authenticated:false});
 assert.equal(r.statusCode,401);
 assert.equal(r.calls.length,0);
});

for(const action of ['dl','play']){
 test(action+' accepts the Okarun Spotify CDN and stores the audio without contacting ZeroTwo',async t=>{
  const host=action==='dl'?'cdn-spotify-dncl.zm.io.vn':'cdn-spotify.zm.io.vn';
  const url='https://'+host+'/fixture.mp3?token=audio-token';
  const r=await run(t,action,link,u=>u.host===okarun?Response.json({resultado:{nome:'Faixa',audios:[{url,extension:'mp3'}]}}):mp3());
  assert.equal(r.statusCode,200);
  assert.deepEqual(r.calls.map(u=>u.host),[okarun,host]);
  assert.equal(r.calls[1].href,url);
  assert.equal(r.writes.length,1);
  assert.equal(r.body.expiresIn,300);
 });
}
test('rejects lookalike CDN hostnames, even when the URL ends in .mp3',async t=>{
 const r=await run(t,'play',link,()=>Response.json({audio:'https://cdn-spotify-dncl.zm.io.vn.example.org/test.mp3'}));
 assert.equal(r.statusCode,502);
 assert.deepEqual(r.calls.map(u=>u.host),[okarun,zero]);
 assert.equal(r.writes.length,0);
});

test('PLAY accepts the international Okarun CDN serving MP3 as binary data',async t=>{
 const audio='https://cdn-spotify-inter.zm.io.vn/song';
 const r=await run(t,'play',link,u=>u.host===okarun?Response.json({audio}):new Response('ID3 sample',{headers:{'content-type':'application/octet-stream'}}));
 assert.equal(r.statusCode,200);
 assert.equal(r.calls[1].href,audio);
 assert.equal(r.writes[0].ContentType,'audio/mpeg');
});
