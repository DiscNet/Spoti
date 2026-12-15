import test from 'node:test';import assert from 'node:assert/strict';import {createPngExporter} from '../image-png-export.js';
function setup(canvas){
 const attrs={},label={textContent:''},button={querySelector:()=>label,setAttribute(k,v){attrs[k]=v},removeAttribute(k){delete attrs[k]}},status={},link={hidden:true,clicks:0,click(){this.clicks++},removeAttribute(k){delete this[k]}},revoked=[];
 const urls={createObjectURL:()=> 'blob:png',revokeObjectURL:v=>revoked.push(v)};
 const preview={hidden:true,removeAttribute(k){delete this[k]}};
 const exporter=createPngExporter({canvas,link,preview,status,button,urls});return {exporter,link,preview,button,status,attrs,label,revoked};
}
test('encoder prepares a native link without initiating any automatic download',()=>{
 let done;const t=setup({toBlob(fn){done=fn}});t.exporter.request('art.png');assert.equal(t.attrs['aria-busy'],'true');assert.equal(t.link.hidden,true);
 done(new Blob(['png'],{type:'image/png'}));assert.equal(t.link.href,'blob:png');assert.equal(t.link.download,'art.png');assert.equal(t.link.hidden,false);assert.equal(t.link.clicks,0);assert.equal(t.button.hidden,true);assert.equal(t.preview.hidden,false);assert.equal(t.preview.href,t.link.href);assert.equal(t.attrs['aria-busy'],undefined);assert.match(t.status.textContent,/Baixar PNG/);
 t.exporter.request('art.png');assert.equal(t.link.clicks,0);t.exporter.invalidate();assert.equal(t.link.hidden,true);assert.equal(t.preview.hidden,true);assert.equal(t.button.hidden,false);assert.deepEqual(t.revoked,['blob:png']);
});
test('late encoder callback cannot export an obsolete edit',()=>{
 const callbacks=[];const t=setup({toBlob(fn){callbacks.push(fn)}});t.exporter.request('old.png');t.exporter.invalidate();t.exporter.request('new.png');
 callbacks[0](new Blob(['old']));assert.equal(t.link.hidden,true);callbacks[1](new Blob(['new']));assert.equal(t.link.download,'new.png');assert.equal(t.link.clicks,0);
});
test('null blob falls back to PNG data URL, and failure is reported',()=>{
 const t=setup({toBlob(fn){fn(null)},toDataURL(){return 'data:image/png;base64,iVBORw0KGgo='}});t.exporter.request('fallback.png');assert.equal(t.link.download,'fallback.png');assert.equal(t.link.hidden,false);
 const e=setup({toBlob(){throw Error('unavailable')},toDataURL(){throw Error('unavailable')}});e.exporter.request('failed.png');assert.match(e.status.textContent,/Não foi possível/);assert.equal(e.attrs['aria-busy'],undefined);
});
