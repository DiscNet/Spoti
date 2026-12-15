import test from 'node:test';import assert from 'node:assert/strict';import {createPngExporter} from '../image-png-export.js';
function setup(canvas){
 const attrs={},label={textContent:''},button={querySelector:()=>label,setAttribute(k,v){attrs[k]=v},removeAttribute(k){delete attrs[k]}},status={},link={hidden:true,clicks:0,click(){this.clicks++},removeAttribute(k){delete this[k]}},revoked=[];
 const urls={createObjectURL:()=> 'blob:png',revokeObjectURL:v=>revoked.push(v)};
 const exporter=createPngExporter({canvas,link,status,button,urls});return {exporter,link,status,attrs,label,revoked};
}
test('asynchronous export has visible progress, persistent direct download and cached retry',()=>{
 let done;const t=setup({toBlob(fn){done=fn}});t.exporter.request('art.png');assert.equal(t.attrs['aria-busy'],'true');assert.equal(t.link.hidden,true);
 done(new Blob(['png'],{type:'image/png'}));assert.equal(t.link.href,'blob:png');assert.equal(t.link.download,'art.png');assert.equal(t.link.hidden,false);assert.equal(t.link.clicks,1);assert.equal(t.attrs['aria-busy'],undefined);assert.match(t.status.textContent,/Baixar PNG/);
 t.exporter.request('art.png');assert.equal(t.link.clicks,2);t.exporter.invalidate();assert.equal(t.link.hidden,true);assert.deepEqual(t.revoked,['blob:png']);
});
test('late encoder callback cannot export an obsolete edit',()=>{
 const callbacks=[];const t=setup({toBlob(fn){callbacks.push(fn)}});t.exporter.request('old.png');t.exporter.invalidate();t.exporter.request('new.png');
 callbacks[0](new Blob(['old']));assert.equal(t.link.hidden,true);callbacks[1](new Blob(['new']));assert.equal(t.link.download,'new.png');assert.equal(t.link.clicks,1);
});
test('null blob falls back to PNG data URL, and failure is reported',()=>{
 const t=setup({toBlob(fn){fn(null)},toDataURL(){return 'data:image/png;base64,iVBORw0KGgo='}});t.exporter.request('fallback.png');assert.equal(t.link.download,'fallback.png');assert.equal(t.link.hidden,false);
 const e=setup({toBlob(){throw Error('unavailable')},toDataURL(){throw Error('unavailable')}});e.exporter.request('failed.png');assert.match(e.status.textContent,/Não foi possível/);assert.equal(e.attrs['aria-busy'],undefined);
});
