import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {storeSpotifyBytes,storeSpotifyDownload} from '../lib/spotify-storage.js';
import {PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {Readable,Writable} from 'node:stream';
import {deliverStoredSpotifyDownload} from '../lib/spotify-storage.js';

const env={
 R2_ACCOUNT_ID:'a'.repeat(32),
 R2_ACCESS_KEY_ID:'test-access',
 R2_SECRET_ACCESS_KEY:'test-secret',
 R2_BUCKET_NAME:'vimobr-storage',
 R2_PUBLIC_URL:'https://cdn.vimobr.space',
 OKARUN_API_KEY:'fixture-secret'
};
const bytes=Buffer.from('fake mp3 bytes');

test('Spotify bytes are stored privately in the temporary R2 namespace',async()=>{
 const calls=[];
 const url=await storeSpotifyBytes(bytes,'audio/mpeg','Demo song.mp3',{
  env,now:1000000,
  makeClient:()=>({send:async command=>calls.push(command),destroy(){}})
 });
 assert.match(url,/^\/api\/spotify\?stored=/);
 assert.equal(calls.length,1);
 assert.ok(calls[0] instanceof PutObjectCommand);
 assert.equal(calls[0].input.Bucket,env.R2_BUCKET_NAME);
 assert.match(calls[0].input.Key,/^spotify-temp\/[a-f0-9-]{36}\.mp3$/);
 assert.deepEqual(calls[0].input.Body,bytes);
 assert.equal(calls[0].input.ContentType,'audio/mpeg');
 assert.equal(calls[0].input.CacheControl,'no-store, max-age=0');
 const token=decodeURIComponent(url.split('stored=')[1]);
 assert.ok(token.length>40);
 assert.ok(!token.includes('spotify-temp/'));
 assert.ok(!token.includes('api.okarunsystem.com.br'));
 assert.ok(!url.includes('cdn.vimobr.space'));
});

test('Spotify URL downloads are restricted to the configured media provider',async()=>{
 let requested=false,uploaded=false;
 const url=await storeSpotifyDownload('https://api.okarunsystem.com.br/media/song.mp3','Track',{
  env,now:2000000,
  fetcher:async(target,options)=>{
   requested=true;
   assert.equal(target,'https://api.okarunsystem.com.br/media/song.mp3');
   assert.equal(options.redirect,'error');
   return new Response(bytes,{headers:{'content-type':'audio/mpeg','content-length':String(bytes.length)}});
  },
  makeClient:()=>({send:async()=>{uploaded=true},destroy(){}})
 });
 assert.ok(requested&&uploaded);
 assert.match(url,/^\/api\/spotify\?stored=/);
 const zeroTwoUrl='https://rapid.spotifydown.app/v2?token=temporary-audio-token';
 const zeroTwoLink=await storeSpotifyDownload(zeroTwoUrl,'Zero Two track',{env,fetcher:async target=>{
  assert.equal(target,zeroTwoUrl);
  return new Response(bytes,{headers:{'content-type':'audio/mpeg','content-length':String(bytes.length)}});
 },makeClient:()=>({send:async command=>{uploaded=true},destroy(){}})});
 assert.match(zeroTwoLink,/^\/api\/spotify\?stored=/);
 await assert.rejects(storeSpotifyDownload('https://evil.example/song.mp3','Track',{env,fetcher:async()=>assert.fail('must reject URL')}));
});

test('unsupported and oversized Spotify files are rejected before upload',async()=>{
 let uploads=0;
 const makeClient=()=>({send:async()=>{uploads++},destroy(){}});
 await assert.rejects(storeSpotifyBytes(bytes,'text/html','Track',{env,makeClient}));
 await assert.rejects(storeSpotifyBytes(Buffer.alloc(100*1048576+1),'audio/mpeg','Track',{env,makeClient}));
 assert.equal(uploads,0);
});

test('Spotify route returns Vimo-owned download tickets instead of provider audio URLs',()=>{
 const source=readFileSync(new URL('../api/spotify.js',import.meta.url),'utf8');
 assert.ok(source.includes('storeSpotifyDownload(normalized.audio'));
 assert.ok(source.includes('deliverStoredSpotifyDownload'));
 assert.ok(!source.includes('downloadTicket('));
});

test('temporary Vimo link streams the stored object and deletes it after download',async()=>{
 const url=await storeSpotifyBytes(bytes,'audio/mpeg','Stored track',{env,now:3000000,makeClient:()=>({send:async()=>{},destroy(){}})});
 const stored=decodeURIComponent(url.split('stored=')[1]);
 const calls=[],chunks=[],headers={};
 const response=new Writable({write(chunk,encoding,callback){chunks.push(Buffer.from(chunk));callback()}});
 response.setHeader=(name,value)=>{headers[name]=value;return response};
 response.status=code=>{response.statusCode=code;return response};
 response.json=value=>{response.jsonBody=value;return response};
 await deliverStoredSpotifyDownload({method:'GET',url,query:{stored},headers:{host:'vimobr.space'},socket:{remoteAddress:'127.0.0.1'}},response,{
  env,now:3000001,
  makeClient:()=>({send:async command=>{
   calls.push(command);
   if(command instanceof GetObjectCommand)return {Body:Readable.from([bytes]),ContentLength:bytes.length};
  },destroy(){}})
 });
 assert.equal(response.statusCode,200);
 assert.equal(headers['Content-Type'],'audio/mpeg');
 assert.match(headers['Content-Disposition'],/Stored_track\.mp3/);
 assert.deepEqual(Buffer.concat(chunks),bytes);
 assert.equal(calls.filter(command=>command instanceof GetObjectCommand).length,1);
 assert.equal(calls.filter(command=>command instanceof DeleteObjectCommand).length,1);
});

test('expired Vimo download links are rejected and their R2 objects are deleted',async()=>{
 const url=await storeSpotifyBytes(bytes,'audio/mpeg','Expired track',{env,now:4000000,makeClient:()=>({send:async()=>{},destroy(){}})});
 const stored=decodeURIComponent(url.split('stored=')[1]),calls=[];
 const response={headers:{},setHeader(name,value){this.headers[name]=value;return this},status(code){this.statusCode=code;return this},json(value){this.body=value;return this}};
 await deliverStoredSpotifyDownload({method:'GET',url,query:{stored},headers:{host:'vimobr.space'},socket:{remoteAddress:'127.0.0.1'}},response,{
  env,now:4000000+16*60*1000,
  makeClient:()=>({send:async command=>calls.push(command),destroy(){}})
 });
 assert.equal(response.statusCode,410);
 assert.equal(calls.length,1);
 assert.ok(calls[0] instanceof DeleteObjectCommand);
});

test('PLAY stores one MP3, supports repeated reads and expires at 300 seconds',async()=>{
 const calls=[],audio=Buffer.from('ID3 synthetic test fixture');
 const makeClient=()=>({send:async command=>{
  calls.push(command);
  if(command instanceof GetObjectCommand)return {Body:Readable.from([audio]),ContentLength:audio.length};
 }});
 const url=await storeSpotifyDownload('https://api.okarunsystem.com.br/fixture.mp3','Fixture',{
  env,now:1000,play:true,makeClient,fetcher:async()=>new Response(audio,{headers:{'Content-Type':'audio/mpeg'}})
 });
 const stored=new URL(url,'https://www.vimobr.space').searchParams.get('stored');
 for(const [now,expected] of [[1001,200],[300999,200],[301000,410]]){
  const chunks=[];
  const res=new Writable({write(chunk,enc,cb){chunks.push(chunk);cb()}});
  res.status=code=>{res.statusCode=code;return res};
  res.setHeader=()=>{};
  res.json=()=>res;
  await deliverStoredSpotifyDownload({method:'GET',url,query:{stored},headers:{host:'vimobr.space'},socket:{remoteAddress:'127.0.0.1'}},res,{env,now,makeClient});
  assert.equal(res.statusCode,expected);
  if(expected===200)assert.deepEqual(Buffer.concat(chunks),audio);
 }
 assert.equal(calls.filter(command=>command instanceof PutObjectCommand).length,1);
 assert.equal(calls.filter(command=>command instanceof DeleteObjectCommand).length,1);
});

test('PLAY never stores an upstream refusal as a file',async()=>{
 await assert.rejects(storeSpotifyDownload('https://api.okarunsystem.com.br/fixture.mp3','Fixture',{
  env,play:true,fetcher:async()=>new Response('Forbidden',{status:403}),
  makeClient:()=>assert.fail('unexpected upload')
 }),{upstreamStatus:403});
});
