import test from 'node:test';
import assert from 'node:assert/strict';
import {createR2Store,isPublicImageUrl,parseR2Config} from '../server/account/r2-storage.js';
const env={R2_ACCOUNT_ID:'a'.repeat(32),R2_ACCESS_KEY_ID:'test-access',R2_SECRET_ACCESS_KEY:'test-secret',R2_BUCKET_NAME:'vimobr-storage',R2_PUBLIC_URL:'https://pub-example.r2.dev'};
const prefix='vimo-public-images/'+'b'.repeat(32)+'/',path=prefix+'11111111-1111-4111-8111-111111111111.jpg';
test('R2 storage adapter scopes keys, retains file extension and uses private S3 endpoint',async()=>{
 let config;const calls=[];
 const store=createR2Store({env,makeClient:options=>{config=options;return {send:async cmd=>{calls.push(cmd);return cmd.constructor.name==='ListObjectsV2Command'?{Contents:[{Key:path,Size:5},{Key:'unrelated.jpg'}]}:{}}}}});
 const listed=await store.list({prefix,limit:31});assert.equal(listed.blobs.length,1);assert.equal(listed.blobs[0].url,env.R2_PUBLIC_URL+'/'+path);
 assert.equal(config.region,'auto');assert.equal(config.endpoint,'https://'+env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com');assert.equal(config.forcePathStyle,true);
 const saved=await store.put(path,Buffer.from('image'),{contentType:'image/jpeg'});assert.ok(saved.url.endsWith('.jpg'));assert.ok(isPublicImageUrl(saved.url,path));assert.equal(calls[1].input.ContentType,'image/jpeg');assert.equal(calls[1].input.IfNoneMatch,'*');
 await store.del(path);assert.equal(calls[2].input.Key,path);
 await assert.rejects(store.del('../private.jpg'));assert.equal(calls.length,3);
});
test('invalid configuration and untrusted public host fail closed',async()=>{
 const store=createR2Store({env:{...env,R2_PUBLIC_URL:'http://pub-example.r2.dev'},makeClient:()=>{throw Error('must not construct')}});
 await assert.rejects(store.list({prefix,limit:31}),{name:'R2ConfigurationError'});
 assert.equal(isPublicImageUrl('https://evil.example/'+path,path),false);
 assert.equal(isPublicImageUrl('https://pub-example.r2.dev/'+path+'?x=1',path),false);
 assert.equal(isPublicImageUrl('https://cdn.vimobr.space/'+path,path),true);
});

test('configuration identifies only the invalid field and normalizes common copied formats',()=>{
 const cfg=parseR2Config({...env,R2_ACCOUNT_ID:'https://'+env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com/',R2_PUBLIC_URL:'pub-example.r2.dev/'});assert.equal(cfg.account,env.R2_ACCOUNT_ID);assert.equal(cfg.publicOrigin,env.R2_PUBLIC_URL);
 for(const field of ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET_NAME','R2_PUBLIC_URL'])assert.throws(()=>parseR2Config({...env,[field]:''}),{name:'R2ConfigurationError',configField:field});
 assert.throws(()=>parseR2Config({...env,R2_PUBLIC_URL:'https://example.com'}),{configField:'R2_PUBLIC_URL'});
});
