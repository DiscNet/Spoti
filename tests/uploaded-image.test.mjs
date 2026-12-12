import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {serveUploaded,uploadedUrl} from '../server/account/uploaded-image.js';
const owner='a'.repeat(32),file='11111111-1111-4111-8111-111111111111.png',key='vimo-public-images/'+owner+'/'+file;
const origin='https://pub-example.r2.dev',bytes=Buffer.from([137,80,78,71,13,10,26,10]);
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},end(body){this.body=body;return this}});
test('public alias maps existing R2 keys without writing objects',()=>{
 assert.equal(uploadedUrl(key),'https://www.vimobr.space/uploaded/'+owner+'/'+file);
 assert.equal(uploadedUrl('private/'+owner+'/'+file),null);
 assert.equal(uploadedUrl('vimo-public-images/'+owner+'/malicious.html'),null);
});
test('GET proxies original image bytes without browser credentials or redirects',async()=>{
 const res=response();let seen;
 await serveUploaded({method:'GET',query:{owner,file},headers:{cookie:'secret',authorization:'secret'}},res,{publicUrl:origin,request:async(u,o)=>{seen={u,o};return new Response(bytes,{headers:{'content-type':'image/png','content-length':String(bytes.length),'set-cookie':'bad=1'}})}});
 assert.equal(res.code,200);assert.deepEqual(res.body,bytes);assert.equal(seen.u,origin+'/'+key);assert.deepEqual(seen.o.headers,{Accept:'image/png'});assert.equal(seen.o.redirect,'error');assert.equal(res.headers['Set-Cookie'],undefined);assert.equal(res.headers['Content-Type'],'image/png');assert.equal(res.headers['X-Content-Type-Options'],'nosniff');
});
test('HEAD works, deletion is reflected by upstream 404, and unsupported routes fail closed',async()=>{
 const res=response();await serveUploaded({method:'HEAD',query:{owner,file}},res,{publicUrl:origin,request:async(u,o)=>{assert.equal(o.method,'HEAD');return new Response(null,{headers:{'content-type':'image/png','content-length':'8'}})}});assert.equal(res.code,200);assert.equal(res.body,undefined);
 for(const [method,query,status] of [['POST',{owner,file},405],['GET',{owner:'../private',file},404],['GET',{owner,file:'test.html'},404],['GET',{owner:[owner],file},404]]){
  const r=response();await serveUploaded({method,query},r,{publicUrl:origin,request:async()=>{assert.fail('must not fetch')}});assert.equal(r.code,status);
 }
 const gone=response();await serveUploaded({method:'GET',query:{owner,file}},gone,{publicUrl:origin,request:async()=>new Response(null,{status:404})});assert.equal(gone.code,404);
});
test('rejects HTML, oversized responses, invalid hosts and arbitrary redirects',async()=>{
 for(const [publicUrl,upstream] of [[origin,new Response('<html>',{headers:{'content-type':'text/html'}})],[origin,new Response(null,{headers:{'content-type':'image/png','content-length':'4000000'}})],['https://evil.example',null]]){
  const r=response();await serveUploaded({method:'GET',query:{owner,file}},r,{publicUrl,request:async()=>{assert.ok(upstream);return upstream}});assert.equal(r.code,502);assert.equal(r.headers['Cache-Control'],'no-store');
 }
});
test('Vercel exposes the same-origin uploaded route',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.ok(config.rewrites.some(x=>x.source==='/uploaded/:owner/:file'&&x.destination==='/api/uploaded?owner=:owner&file=:file'));
});
