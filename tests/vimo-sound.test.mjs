import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('sound is present on all first-party site routes, excluded from separate games',()=>{
  for(const p of ['404','admin','android','api-dashboard','community','docs','group-chat','home','index','login','perfil','privacidade','termos','upload']){
    const html=read(p+'.html'); assert.match(html,/vimo-sound\.js\?v=1/); assert.match(html,/vimo-sound\.css\?v=1/);
  }
});
function fixture(saved='off'){
  const handlers={},windowHandlers={}, attrs={}, sounds=[], storage=new Map([['vimo.sound.v1',saved]]);
  let button, contexts=0, time=0;
  const param=()=>({value:0,setValueAtTime(v){this.value=v},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}});
  class Audio {
    constructor(){contexts++; this.state='suspended';this.currentTime=0;this.destination={};}
    resume(){this.state='running';return Promise.resolve()}
    createGain(){return{gain:param(),connect(){},disconnect(){}}}
    createOscillator(){return{frequency:param(),connect(){},disconnect(){},start(){sounds.push(this.frequency.value)},stop(){}}}
  }
  const doc={body:{classList:{contains:()=>false}},hidden:false,
    querySelector:()=>({append(el){button=el}}),createElement:()=>({setAttribute(n,v){attrs[n]=v},querySelector(){return null},addEventListener(_,f){this.click=f}}),
    addEventListener(n,f){handlers[n]=f}};
  runInNewContext(read('vimo-sound.js'),{document:doc,window:{AudioContext:Audio,addEventListener(n,f){windowHandlers[n]=f}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},performance:{now:()=>time}});
  const target={closest(s){if(s.startsWith('.vimo-sound-toggle'))return null;if(s.startsWith('input'))return null;return this},matches:s=>s==='a[href]',contains:()=>false};
  return {doc,button,attrs,sounds,storage,contexts:()=>contexts,advance:()=>time+=200,click(trusted=true){handlers.click({isTrusted:trusted,button:0,target})},sync:windowHandlers.storage};
}
test('default silence, trusted activation, bass cue, persistence, hidden-tab silence',async()=>{
 const f=fixture();assert.equal(f.attrs['aria-pressed'],'false');f.click();assert.equal(f.contexts(),0);
 f.button.click({isTrusted:false});assert.equal(f.contexts(),0);
 f.button.click({isTrusted:true});await Promise.resolve();await Promise.resolve();
 assert.equal(f.attrs['aria-pressed'],'true');assert.equal(f.storage.get('vimo.sound.v1'),'on');assert.equal(f.contexts(),1);
 assert.deepEqual(f.sounds,[108,216]);f.advance();f.click(false);assert.equal(f.sounds.length,2);
 f.click();assert.deepEqual(f.sounds,[108,216,118,236]);f.advance();f.doc.hidden=true;f.click();assert.equal(f.sounds.length,4);
 f.button.click({isTrusted:true});assert.equal(f.storage.get('vimo.sound.v1'),'off');
 const other=fixture('on');assert.equal(other.attrs['aria-pressed'],'true');assert.equal(other.contexts(),0);
 other.click();await Promise.resolve();await Promise.resolve();assert.deepEqual(other.sounds,[118,236]);
});
