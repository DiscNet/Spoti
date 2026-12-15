import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('site-updater.js');
function boot(old,stored=old){
 let current=old,time=100000,check,replace,fetchCount=0,builtAt,release=null,liveCommit='a'.repeat(40);
 const values=new Map([['vimo.site-build.seen',stored]]),nodes=new Map();
 function node(){return {dataset:{},hidden:true,textContent:'',disabled:false,events:{},setAttribute(){},addEventListener(k,f){this.events[k]=f},querySelector(s){return get(s)}}}
 const get=s=>{if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)};
 const notice=node(),doc={hidden:false,documentElement:{dataset:{}},querySelector(){return {content:old}},createElement(){return notice},body:{append(){}},addEventListener(){}};
 const ctx={document:doc,window:{addEventListener(){}},navigator:{onLine:true},localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},URL,location:{href:'https://example.org/diagnostico?tab=audio#current',replace:v=>replace=v},history:{replaceState(){}},Date:class extends Date{static now(){return time}},AbortSignal,matchMedia:()=>({matches:false}),setInterval:f=>check=f,setTimeout:f=>{f();return 1},clearTimeout(){},fetch:async(url)=>{fetchCount++;return {ok:true,json:async()=>url==='/api/release-status'?release:({version:current,builtAt,commit:liveCommit})}}};
 vm.runInNewContext(source,ctx);
 return {notice,get,values,doc,fetchCount:()=>fetchCount,replace:()=>replace,check:async (v,date,phase,commit)=>{current=v;builtAt=date;time+=45000;if(phase!==undefined)release=phase?{...phase,updatedAt:new Date(time).toISOString()}:null;if(commit)liveCommit=commit;await check()}};
}
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
test('first visit stays quiet, changed deployment appears without forced reload',async()=>{
 const t=boot(a);await new Promise(setImmediate);assert.equal(t.notice.hidden,true);await t.check(b);assert.equal(t.notice.hidden,false);assert.equal(t.notice.dataset.kind,'available');assert.equal(t.replace(),undefined);
 t.get('#vr-action').events.click();const url=new URL(t.replace());assert.equal(url.pathname,'/diagnostico');assert.equal(url.searchParams.get('tab'),'audio');assert.equal(url.hash,'#current');assert.equal(url.searchParams.get('vimo-build'),b.slice(0,16));
});
test('dismissal does not repeat for same build, a later build is detected',async()=>{
 const t=boot(a);await new Promise(setImmediate);await t.check(b);t.get('.vr-close').events.click();assert.equal(t.notice.hidden,true);await t.check(b);assert.equal(t.notice.hidden,true);await t.check(c);assert.equal(t.notice.hidden,false);
});
test('newly loaded build shows installation confirmation and hidden tab avoids polling',async()=>{
 const t=boot(b,a);await new Promise(setImmediate);assert.equal(t.notice.dataset.kind,'installed');assert.equal(t.values.get('vimo.site-build.seen'),b);
 const n=t.fetchCount();t.doc.hidden=true;await t.check(c);assert.equal(t.fetchCount(),n);
});
test('build embeds a real release id and serves an uncached manifest',()=>{
 const build=read('scripts/build-site.mjs'),config=JSON.parse(read('vercel.json'));
 assert.ok(build.includes("releaseHash.digest('hex')"));assert.ok(build.includes("html.replace('__VIMO_BUILD__',siteVersion)"));assert.ok(build.includes("site-version.json"));
 assert.ok(config.headers.some(h=>h.source==='/site-version.json'&&h.headers.some(x=>x.value.includes('no-store'))));
 for(const p of ['index.html','perfil.html','login.html','termos.html','privacidade.html'])assert.ok(read(p).includes('name="vimo-build" content="__VIMO_BUILD__"'));
});
// The v09 lab replaces the old specimen with an isolated, on-demand document.
function bootLab({write=async()=>{},responses}={}){
 const app=read('liquid-glass-lab.js'),raw=read('assets/liquid-glass-effect-09.html');
 const nodes=new Map(),events={},messages=[],requests=[],writes=[];
 function node(){return {hidden:false,disabled:false,textContent:'',value:'',dataset:{},events:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.events[k]=f},focus(){this.focused=true},select(){this.selected=true},replaceChildren(el){this.child=el}}}
 const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 const panel=get('panel-liquid-glass-lab');panel.hidden=true;get('lg-copy').disabled=true;get('lg-export').hidden=true;
 const document={hidden:false,getElementById:get,addEventListener(k,f){events[k]=f},createElement(tag){assert.equal(tag,'iframe');const el=node();el.contentWindow={postMessage(value,origin){messages.push({value,origin})}};return el}};
 vm.runInNewContext(app,{document,window:{addEventListener(){}},navigator:{clipboard:{writeText(value){writes.push(value);return write(value)}}},fetch:async(url)=>{requests.push(url);return {ok:true,text:async()=>responses?.length?responses.shift():raw}}});
 return {raw,get,events,panel,messages,requests,writes,async open(){panel.hidden=false;events['spoti:tool']();await new Promise(setImmediate)}};
}
test('copy button reports success only after clipboard resolves and preserves manual fallback',async()=>{
 let release;const pending=new Promise(resolve=>{release=resolve});
 const t=bootLab({write:()=>pending});await t.open();assert.equal(t.get('lg-copy').disabled,false);
 t.get('lg-x').value='25';t.get('lg-x').events.input();t.get('lg-shape-circle').events.click();const copying=t.get('lg-copy').events.click();assert.equal(t.writes[0],t.raw.replace('data-x="50"','data-x="25"').replace('data-shape="pill"','data-shape="circle"'));assert.equal(t.get('lg-shape-circle').attrs['aria-pressed'],'true');assert.equal(t.get('lg-feedback').textContent,'');
 release();await copying;assert.equal(t.get('lg-feedback').textContent,'HTML completo do efeito copiado.');assert.equal(t.get('lg-export').hidden,true);
 const denied=bootLab({write:async()=>{throw Error('Permission denied')}});await denied.open();await denied.get('lg-copy').events.click();
 assert.equal(denied.get('lg-export').value,denied.raw);assert.equal(denied.get('lg-export').hidden,false);assert.equal(denied.get('lg-export').selected,true);assert.equal(denied.get('lg-export').focused,true);
});
test('lab mounts only on demand, keeps the original renderer isolated and pauses when hidden',async()=>{
 const t=bootLab();assert.equal(t.requests.length,0);await t.open();assert.deepEqual(t.requests,['/assets/liquid-glass-effect-09.html?v=3']);
 const frame=t.get('lg09-frame-host').child;assert.equal(frame.attrs.sandbox,'allow-scripts');assert.equal(frame.attrs.referrerpolicy,'no-referrer');
 assert.ok(frame.srcdoc.includes('overflow:hidden'));assert.ok(frame.srcdoc.includes('function makeGPU()'));assert.ok(frame.srcdoc.includes('function canvas2d()'));assert.doesNotThrow(()=>new vm.Script(frame.srcdoc.split('<script>')[1].split('</script>')[0]));
 frame.events.load();t.get('lg-shape-square').events.click();assert.equal(t.messages.at(-1).value.shape,'square');assert.equal(t.messages.filter(m=>m.value.type==='vimo-glass-lab-visibility').at(-1).value.active,true);t.panel.hidden=true;t.events['spoti:tool']();assert.equal(t.messages.filter(m=>m.value.type==='vimo-glass-lab-visibility').at(-1).value.active,false);
 await t.open();assert.equal(t.get('lg09-frame-host').child,frame);assert.equal(t.requests.length,1);assert.equal(t.messages.filter(m=>m.value.type==='vimo-glass-lab-visibility').at(-1).value.active,true);
 const html=read('index.html');assert.ok(html.includes('id="lg-copy"')&&html.includes('id="lg-x"'));assert.ok(!html.includes('UTILITÁRIOS / OPTICAL LAB'));assert.ok(!html.includes('AURORA / 01'));assert.ok(!source.includes('BUILD / '));assert.ok(!source.includes('VIMOBR<span> / </span>'));
});
test('invalid lab response is not cached and retry loads the actual source',async()=>{
 const t=bootLab({responses:['<html>Bad gateway</html>']});await t.open();assert.equal(t.get('lg09-retry').hidden,false);assert.equal(t.get('lg-copy').disabled,true);assert.equal(t.get('lg09-frame-host').child,undefined);
 await t.get('lg09-retry').events.click();assert.equal(t.requests.length,2);assert.equal(t.get('lg09-retry').hidden,true);assert.ok(t.get('lg09-frame-host').child);
});

test('release visual uses the fixed VimoBr identity and finite motion',()=>{
 const css=read('site-updater.css');
 for(const token of ['--vr-black:#000000','--vr-white:#ffffff','--vr-violet:#7d39eb','--vr-lime:#c6ff33'])assert.ok(css.includes(token));
 assert.ok(source.includes('/assets/vimo-ondas.png')&&css.includes('/assets/home-fluted-v3.svg'));
 assert.ok(css.includes('min-height:44px')&&css.includes('prefers-reduced-motion:reduce'));
 assert.ok(!css.includes('infinite')&&!css.includes('backdrop-filter'));
 assert.ok(source.includes('notice.inert=true')&&source.includes('notice.inert=false'));
 for(const p of ['home.html','index.html','docs.html','api-dashboard.html','upload.html','perfil.html','login.html','admin.html','privacidade.html','termos.html','community.html','group-chat.html']){
  const html=read(p);assert.match(html, /\/site-updater\.css\?v=[1-9]\d*"/,p);assert.match(html, /\/site-updater\.js\?v=[1-9]\d*"/,p);
 }
});
test('available and installed states have distinct copy and real version labels',async()=>{
 const t=boot(a);await new Promise(setImmediate);await t.check(b);
 assert.equal(t.get('#vr-version-label').textContent,'NOVA VERSÃO');
 assert.equal(t.get('#vr-version').textContent,'BBBBBBB');
 const installed=boot(b,a);assert.equal(installed.get('#vr-version-label').textContent,'VERSÃO ATUAL');
 assert.equal(installed.get('#vr-version').textContent,'BBBBBBB');
});

test('version details are derived from manifest and current build; missing dates stay hidden',async()=>{
 const t=boot(a);await new Promise(setImmediate);await t.check(b,'2026-12-14T12:34:00.000Z');
 assert.equal(t.get('#vr-previous').textContent,'Em uso: AAAAAAA');
 assert.equal(t.get('#vr-built-at').dateTime,'2026-12-14T12:34:00.000Z');
 assert.equal(t.get('#vr-built-at').hidden,false);
 await t.check(c,'invalid');
 assert.equal(t.get('#vr-built-at').hidden,true);
 assert.ok(!source.includes('V / RELEASE'));
});

test('queued and deploying alerts precede manifest publication, without reloading',async()=>{
 const t=boot(a),commit='b'.repeat(40);await new Promise(setImmediate);
 await t.check(a,undefined,{state:'queued',commit});assert.equal(t.notice.dataset.kind,'queued');assert.equal(t.notice.hidden,false);
 t.get('#vr-action').events.click();assert.equal(t.replace(),undefined);assert.equal(t.notice.hidden,true);
 await t.check(a,undefined,{state:'queued',commit});assert.equal(t.notice.hidden,true);
 await t.check(a,undefined,{state:'deploying',commit});assert.equal(t.notice.dataset.kind,'deploying');
 await t.check(a,undefined,{state:'ready',commit});assert.equal(t.replace(),undefined);assert.equal(t.notice.dataset.kind,'deploying');
 await t.check(b,undefined,{state:'ready',commit},commit);assert.equal(t.notice.dataset.kind,'available');assert.equal(t.replace(),undefined);
});
test('failed release only announces after its pending state was observed',async()=>{
 const t=boot(a),commit='b'.repeat(40);await new Promise(setImmediate);
 await t.check(a,undefined,{state:'failed',commit});assert.equal(t.notice.hidden,true);
 await t.check(a,undefined,{state:'deploying',commit});assert.equal(t.notice.dataset.kind,'deploying');
 await t.check(a,undefined,{state:'failed',commit});assert.equal(t.notice.dataset.kind,'failed');t.get('#vr-action').events.click();assert.equal(t.replace(),undefined);
});

test('release notices use a compact in-flow strip and optional details',async()=>{
 const css=read('site-updater.css');
 assert.match(css,/\.vimo-release\s*\{[\s\S]*?position:relative;inset:auto;z-index:auto/);
 assert.ok(!css.includes('position:fixed'));
 assert.ok(source.includes('header.after(notice)'));
 assert.ok(source.includes('aria-controls="vr-details"'));
 const t=boot(a);await new Promise(setImmediate);await t.check(b);
 assert.equal(t.get('#vr-details').hidden,true);
 t.get('.vr-details-toggle').events.click();assert.equal(t.get('#vr-details').hidden,false);assert.equal(t.replace(),undefined);
 t.get('.vr-details-toggle').events.click();assert.equal(t.get('#vr-details').hidden,true);
 await t.check(c);assert.equal(t.get('#vr-details').hidden,true);
});
