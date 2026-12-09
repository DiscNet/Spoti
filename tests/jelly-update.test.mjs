import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../jelly/update-notice.js',import.meta.url),'utf8');
test('update notice detects a changed build and refreshes only on click',async()=>{
 const old='a'.repeat(64),next='b'.repeat(64);let version=old,check,click,reload;
 const panel={hidden:true,addEventListener(){}},button={addEventListener(_event,fn){click=fn}};
 const context={URL,Date,AbortSignal,navigator:{onLine:true},location:{href:'https://example.com/jelly/index.html?room=abc',replace(v){reload=v}},document:{hidden:false,querySelector(){return {content:old}},getElementById(id){return id==='j-update-dialog'?panel:button},addEventListener(){}},window:{addEventListener(){}},setInterval(fn){check=fn},fetch:async()=>({ok:true,json:async()=>({version})})};
 vm.runInNewContext(source,context);await new Promise(setImmediate);assert.equal(panel.hidden,true);version=next;await check();assert.equal(panel.hidden,false);assert.equal(reload,undefined);click();assert.equal(new URL(reload).searchParams.get('room'),'abc');assert.equal(new URL(reload).searchParams.get('build'),next.slice(0,16));
});
