import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const lum=hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
test('reference colors have distinct roles and readable contrast',()=>{
 const css=read('home.css');
 for(const token of ['--home-black: #000000','--home-violet: #7d39eb','--home-lime: #c6ff33','--home-white: #ffffff','--home-primary: var(--home-lime)','--home-primary-ink: var(--home-black)'])assert.ok(css.includes(token),token);
 assert.ok(ratio('c6ff33','000000')>=4.5);
 assert.ok(ratio('ffffff','7d39eb')>=4.5);
 assert.ok(ratio('7d39eb','000000')>=3);
 assert.ok(ratio('bba0ff','000000')>=4.5);
 assert.ok(ratio('6530c8','ffffff')>=4.5);
});
test('landing palette preserves user theme controls and is not loaded into the tools workspace',()=>{
 const home=read('home.html'),tools=read('index.html'),js=read('home.js'),css=read('home.css');
 assert.match(home,/<link\b[^>]*\bhref="\/home\.css\?v=[1-9]\d*"[^>]*>/);assert.ok(!tools.includes('/home.css'));
 assert.ok(home.includes('data-theme-toggle'));assert.ok(!home.includes('data-accent-toggle'));assert.ok(!tools.includes('data-accent-toggle'));
 assert.ok(css.includes('html[data-vimo-theme="light"]'));assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
 assert.ok(js.includes("document.addEventListener('vimo:theme',syncHomeChrome)"));
 assert.ok(home.includes('href="/ferramentas"'));assert.ok(home.includes('id="team-members"'));
});

test('tools share fixed reference tokens, navigation violet and primary lime with black text',()=>{
 const css=read('tools-ui.css'),html=read('index.html');
 for(const token of ['--desk-black: #000000','--desk-white: #ffffff','--desk-violet: #7d39eb','--desk-lime: #c6ff33','--desk-action: var(--desk-lime)','--desk-action-ink: var(--desk-black)'])assert.ok(css.includes(token),token);
 assert.ok(css.includes('background: var(--desk-violet) !important'));
 assert.ok(css.includes('color: var(--desk-action-ink)'));
 assert.match(html,/\/tools-ui\.css\?v=[1-9]\d*/);
 for(const name of ['home','index','admin','login','perfil'])assert.ok(!read(name+'.html').includes('data-accent-toggle'),name);
});

test('editorial home keeps neutral surfaces and brand accents',()=>{const h=read('home.html'),c=read('home-editorial.css');assert.ok(h.includes('/home-editorial.css?v=1'));assert.ok(c.includes('--home-primary:#c6ff33'));assert.ok(c.includes('background:#7d39eb;color:#fff'));assert.ok(!c.includes('radial-gradient')&&!c.includes('linear-gradient'));assert.ok(!h.includes('home-fluted-toggle')&&!h.includes('/home-fluted.js'));assert.ok(!h.includes('feature-art')&&!h.includes('home-end'));assert.ok(h.includes('/assets/showcase/image-lab.jpg'))});
test('studio catalog, comparison, downloads, arcade and team have separate sections',()=>{const h=read('home.html');const ids=['recursos','demonstracoes','downloads','arcade','equipe'];for(let i=1;i<ids.length;i++)assert.ok(h.indexOf('id="'+ids[i-1]+'"')<h.indexOf('id="'+ids[i]+'"'));assert.equal((h.match(/class="studio-category"/g)||[]).length,4);assert.ok(h.includes('id="showcase-range"')&&h.includes('id="team-members"'));});
