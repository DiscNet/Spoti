import test from 'node:test';import assert from 'node:assert/strict';import {createPngExporter} from '../image-png-export.js';
const png='data:image/png;base64,iVBORw0KGgo=';
function setup(canvas){
 const attrs={},label={textContent:'Exportar PNG'},button={hidden:false,querySelector:()=>label,setAttribute(k,v){attrs[k]=v},removeAttribute(k){delete attrs[k]}},status={},downloads=[],revoked=[],deferred=[],blobs=[];
 const link={hidden:true,click(){downloads.push({href:this.href,name:this.download})},removeAttribute(k){delete this[k]}};
 const urls={createObjectURL(blob){blobs.push(blob);return 'blob:png-'+blobs.length},revokeObjectURL:v=>revoked.push(v)};
 const exporter=createPngExporter({canvas,link,status,button,urls,defer:fn=>deferred.push(fn)});
 return {exporter,link,button,status,attrs,label,downloads,revoked,deferred,blobs};
}
test('one tap encodes and initiates one download synchronously without a second button',()=>{
 let encodes=0;const t=setup({toDataURL(type){assert.equal(type,'image/png');encodes++;return png}});
 assert.equal(t.exporter.request('art.png'),true);
 assert.deepEqual(t.downloads,[{href:'blob:png-1',name:'art.png'}]);
 assert.equal(t.link.hidden,true);assert.equal(t.button.hidden,false);assert.equal(t.attrs['aria-busy'],undefined);
 assert.equal(t.blobs[0].type,'image/png');assert.equal(t.blobs[0].size,8);
 assert.match(t.status.textContent,/solicitado/);
 t.exporter.request('art.png');assert.equal(t.downloads.length,2);assert.equal(encodes,1);
});
test('editing invalidates cached PNG without starting a download and defers URL revocation',()=>{
 let encodes=0;const t=setup({toDataURL(){encodes++;return png}});
 t.exporter.request('old.png');t.exporter.invalidate();
 assert.equal(t.downloads.length,1);assert.equal(t.link.href,undefined);assert.deepEqual(t.revoked,[]);
 t.exporter.request('new.png');assert.equal(encodes,2);assert.deepEqual(t.downloads[1],{href:'blob:png-2',name:'new.png'});
 t.deferred[0]();assert.deepEqual(t.revoked,['blob:png-1']);
});
test('invalid data and encoding errors never initiate a download',()=>{
 for(const toDataURL of [()=> 'data:,',()=> 'data:image/png;base64,',()=>{throw Error('unavailable')}]){
  const t=setup({toDataURL});assert.equal(t.exporter.request('failed.png'),false);
  assert.equal(t.downloads.length,0);assert.equal(t.attrs['aria-busy'],undefined);assert.match(t.status.textContent,/Não foi possível/);
 }
});
