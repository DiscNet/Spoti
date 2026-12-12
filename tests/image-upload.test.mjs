import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeImage,imageUploadAction,MAX_BYTES,MAX_IMAGES} from '../server/account/image-upload.js';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG6sAAAAASUVORK5CYII=','base64');
const good={action:'image-upload-create',extension:'png',type:'image/png',base64:png.toString('base64'),public:true};
const user={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'};
function response(){return {status(n){this.code=n;return this},json(data){this.data=data;return this}}}
const origin='https://example.public.blob.vercel-storage.com/';
test('validates supported image signatures, extension and payload size',()=>{
 assert.equal(decodeImage(good).ext,'png');
 assert.equal(decodeImage({...good,extension:'jpg'}),null);
 assert.equal(decodeImage({...good,type:'text/html'}),null);
 assert.equal(decodeImage({...good,extension:'svg',type:'image/svg+xml'}),null);
 assert.equal(decodeImage({...good,base64:Buffer.from('<html>bad</html>').toString('base64')}),null);
 assert.equal(decodeImage({...good,base64:'A'.repeat(MAX_BYTES*2)}),null);
});
test('publishes real public URL with extension, random name and no raw account ID',async()=>{
 let captured;const store={list:async()=>({blobs:[]}),put:async(path,bytes,opts)=>{captured={path,bytes,opts};return {pathname:path,url:origin+path}}};
 const r=response();await imageUploadAction({body:good},r,user,store,'test-token');
 assert.equal(r.code,201);assert.ok(r.data.item.url.endsWith('.png'));assert.equal(r.data.item.url,'https://www.vimobr.space/uploaded/'+captured.path.slice('vimo-public-images/'.length));assert.ok(!captured.path.includes(user.id));assert.equal(captured.opts.access,'public');assert.equal(captured.opts.contentType,'image/png');assert.equal(captured.opts.allowOverwrite,false);assert.deepEqual(captured.bytes,png);
});
test('requires explicit publication, valid account, token and available quota',async()=>{
 const store={list:async()=>({blobs:Array(MAX_IMAGES).fill({})})};
 for(const [body,identity,token,status] of [[{...good,public:false},user,'t',400],[good,{},'t',401],[good,user,'',503],[good,user,'t',409]]){
  const r=response();await imageUploadAction({body},r,identity,store,token);assert.equal(r.code,status)
 }
});
test('cannot delete arbitrary paths or images owned by a different account',async()=>{
 let deleted=false;const store={list:async()=>({blobs:[]}),del:async()=>{deleted=true}};
 const bad=response();await imageUploadAction({body:{action:'image-upload-delete',id:'../private.png'}},bad,user,store,'t');assert.equal(bad.code,400);
 const missing=response();await imageUploadAction({body:{action:'image-upload-delete',id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.png'}},missing,user,store,'t');assert.equal(missing.code,404);assert.equal(deleted,false);
});
test('upload page is linked and routed',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(read('index.html').includes('href="/upload" id="vimo-open-upload"'));
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/upload'&&r.destination==='/upload.html'));
 assert.ok(read('scripts/build-site.mjs').includes("'upload.html'"));
 assert.ok(read('server/account/session.js').includes('imageUploadAction(req,res,identity)'));
});
