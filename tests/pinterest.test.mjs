import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{extractImages,pinImage} from '../api/pinterest.js';
import {mockFeatureService} from './helpers/feature-service.mjs';
function response(){return {code:200,headers:{},body:null,setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},send(v){this.body=v;return this},json(v){this.body=v;return this}}}
function request(q='arte roxa & luz'){return {method:'POST',headers:{'content-type':'application/json',host:'www.vimobr.space'},body:{q},socket:{remoteAddress:'pinterest-test'}}}
test('Okarun Pinterest uses GET with text and server-only key; accepts JPEG',async()=>{
 const previous=process.env.OKARUN_API_KEY, feature=mockFeatureService('pinterest');
 process.env.OKARUN_API_KEY='test-secret';
 const jpg=Buffer.from([255,216,255,224,0,1,255,217]);
 try{
  let calls=0;
  feature.upstream=async(url,options)=>{
   calls++;assert.equal(url.origin,'https://api.okarunsystem.com.br');assert.equal(url.pathname,'/api/pinterest');
   assert.equal(url.searchParams.get('text'),'arte roxa & luz');assert.equal(url.searchParams.get('apikey'),'test-secret');
   assert.equal(url.searchParams.has('q'),false);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
   return new Response(jpg,{headers:{'content-type':'image/jpeg'}});
  };
  const res=response();await handler(request(),res);assert.equal(calls,1);assert.equal(res.code,200);assert.equal(res.headers['Content-Type'],'image/jpeg');assert.deepEqual(res.body,jpg);assert.equal(feature.checks,1);
  feature.mode='paused';const paused=response();await handler(request(),paused);assert.equal(paused.code,503);assert.equal(calls,1);assert.match(paused.body.error,/pausado/);
  feature.mode='unavailable';const unavailable=response();await handler(request(),unavailable);assert.equal(unavailable.code,503);assert.equal(calls,1);assert.match(unavailable.body.error,/indisponível/);
  feature.mode='enabled';
  feature.upstream=async()=>new Response(JSON.stringify({error:'test-secret'}),{status:403,headers:{'content-type':'application/json'}});
  const refused=response();await handler(request(),refused);assert.equal(refused.code,502);assert.equal(refused.body.upstreamStatus,403);assert.ok(!JSON.stringify(refused.body).includes('test-secret'));
  feature.upstream=async()=>new Response('<html>not an image</html>',{headers:{'content-type':'text/html'}});
  const malformed=response();await handler(request(),malformed);assert.equal(malformed.code,502);
 }finally{feature.restore();if(previous===undefined)delete process.env.OKARUN_API_KEY;else process.env.OKARUN_API_KEY=previous}
});
test('Pinterest JSON compatibility deduplicates direct pinimg URLs and rejects other hosts',()=>{
 const url='https://i.pinimg.com/originals/ab/cd/ef/0123456789abcdef0123456789abcdef.jpg';
 const duplicate=url.replace('/originals/','/736x/');
 assert.equal(pinImage('https://tokito-apis.com.br/uploads/old.jpg'),null);
 assert.equal(pinImage('https://api.okarunsystem.com.br/api/pinterest?apikey=secret'),null);
 assert.equal(pinImage('https://localhost/a.jpg'),null);
 const images=extractImages({data:[{image:url},{image:duplicate},{image:'https://evil.example/image.jpg'}]});
 assert.equal(images.length,1);assert.equal(images[0].url,url);assert.equal(images[0].thumbnail,url.replace('/originals/','/236x/'));
});
