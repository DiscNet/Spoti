import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {storeSpotifyBytes,storeSpotifyDownload} from '../lib/spotify-storage.js';
import {PutObjectCommand} from '@aws-sdk/client-s3';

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
 const payload=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString());
 assert.equal(payload.expires,1000000+15*60*1000);
 assert.equal(payload.key,calls[0].input.Key);
 assert.equal(payload.stem,'Demo_song');
 assert.ok(!url.includes('api.okarunsystem.com.br'));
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
