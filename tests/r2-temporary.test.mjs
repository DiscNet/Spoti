import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withTemporaryR2Image} from '../server/account/r2-temporary.js';
const env={R2_ACCOUNT_ID:'a'.repeat(32),R2_ACCESS_KEY_ID:'test-access',R2_SECRET_ACCESS_KEY:'test-secret',R2_BUCKET_NAME:'vimobr-storage',R2_PUBLIC_URL:'https://cdn.vimobr.space'};
const bytes=Buffer.from([137,80,78,71,13,10,26,10]);
test('temporary image uses same bucket, isolated prefix, original bytes and no-store; cleanup before result',async()=>{
 const calls=[];let destroyed=false;
 const result=await withTemporaryR2Image(bytes,'image/png',async url=>{assert.equal(calls.length,1);assert.equal(url,env.R2_PUBLIC_URL+'/'+calls[0].input.Key);return 'processed'},{env,makeClient:config=>{assert.equal(config.endpoint,'https://'+env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com');return {send:async cmd=>{calls.push(cmd)},destroy(){destroyed=true}}}});
 assert.equal(result,'processed');assert.equal(calls.length,2);assert.equal(calls[0].input.Bucket,env.R2_BUCKET_NAME);assert.match(calls[0].input.Key,/^removebg-temp\/[a-f0-9-]{36}\.png$/);assert.deepEqual(calls[0].input.Body,bytes);assert.equal(calls[0].input.CacheControl,'no-store, max-age=0');assert.equal(calls[1].constructor.name,'DeleteObjectCommand');assert.equal(calls[1].input.Key,calls[0].input.Key);assert.equal(destroyed,true);
});
test('cleanup retries after processing fails',async()=>{
 const calls=[];await assert.rejects(withTemporaryR2Image(bytes,'image/jpeg',async()=>{throw Error('upstream failed')},{env,makeClient:()=>({send:async cmd=>{calls.push(cmd);if(calls.length===2)throw Error('delete temporarily failed')}})}),/upstream failed/);
 assert.equal(calls.length,3);assert.ok(calls[0].input.Key.endsWith('.jpg'));assert.equal(calls[2].input.Key,calls[0].input.Key);
});
test('ambiguous upload errors trigger cleanup, but conflicts never delete existing objects',async()=>{
 for(const status of [503,412]){
  const calls=[];await assert.rejects(withTemporaryR2Image(bytes,'image/webp',()=>assert.fail('must not process'),{env,makeClient:()=>({send:async cmd=>{calls.push(cmd);if(calls.length===1)throw Object.assign(Error('upload failed'),{$metadata:{httpStatusCode:status}})}})}),/upload failed/);
  assert.equal(calls.length,status===412?1:2);
 }
});
test('removebg handler no longer relies on Vercel Blob and cleans before returning',()=>{
 const source=readFileSync(new URL('../ai/removebg.js',import.meta.url),'utf8');assert.ok(source.includes('withTemporaryR2Image(local.bytes,local.type,processImage)'));assert.ok(!source.includes('@vercel/blob'));assert.ok(!source.includes('BLOB_READ_WRITE_TOKEN'));assert.ok(source.indexOf('await withTemporaryR2Image')<source.indexOf('return res.status(200).send(result.bytes)'));
});

test('upscale uses an isolated prefix and retains 2x/4x pipeline result without touching permanent objects',async()=>{
 const calls=[];const output={status:200,json:{url:'https://example.org/result.png'}};
 const result=await withTemporaryR2Image(bytes,'image/webp',async url=>{assert.match(url,/\/upscale-temp\/[a-f0-9-]{36}\.webp$/);return output},{env,purpose:'upscale',makeClient:()=>({send:async cmd=>{calls.push(cmd)}})});
 assert.deepEqual(result,output);assert.equal(calls.length,2);assert.match(calls[0].input.Key,/^upscale-temp\//);assert.equal(calls[1].input.Key,calls[0].input.Key);
 await assert.rejects(withTemporaryR2Image(bytes,'image/png',()=>{}, {env,purpose:'vimo-public-images',makeClient:()=>assert.fail('must reject invalid namespace')}),/Invalid temporary image purpose/);
});
test('upscale handler uses R2 while preserving Okarun scale and response variants',()=>{
 const source=readFileSync(new URL('../ai/upscale.js',import.meta.url),'utf8');
 assert.ok(source.includes("withTemporaryR2Image(local.bytes,local.type,processImage,{purpose:'upscale'})"));assert.ok(!source.includes('@vercel/blob'));assert.ok(!source.includes('BLOB_READ_WRITE_TOKEN'));
 assert.ok(source.includes("scale!==2&&scale!==4"));assert.ok(source.includes("endpoint.searchParams.set('scale',String(scale))"));
 assert.ok(source.includes("return {status:200,type,bytes}"));assert.ok(source.includes("return {status:200,json:{url:output}}"));
 assert.ok(source.indexOf('await withTemporaryR2Image')<source.indexOf('return res.status(result.status).send(result.bytes)'));
 assert.ok(source.indexOf('await withTemporaryR2Image')<source.indexOf("downloadTicket('upscale',result.json.url"));
 assert.ok(source.includes('return res.status(result.status).json(json)'));
});
