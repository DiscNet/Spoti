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
 assert.ok(home.includes('/home.css?v=8'));assert.ok(!tools.includes('/home.css'));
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
 assert.ok(html.includes('/tools-ui.css?v=4'));
 for(const name of ['home','index','admin','login','perfil'])assert.ok(!read(name+'.html').includes('data-accent-toggle'),name);
});

test('color blocking gives white and lime their own large surfaces',()=>{
 const home=read('home.css'),tools=read('tools-ui.css');
 assert.match(home,/\.vimo-home #recursos\s*\{[^}]*background:var\(--home-white\)/);
 assert.match(home,/\.vimo-home #recursos \.feature-audio\s*\{[^}]*background:var\(--home-lime\)/);
 assert.match(home,/\.vimo-home \.home-end\s*\{[^}]*background:var\(--home-lime\)/);
 assert.match(tools,/\.vimo-workspace #work-main :is\(#panel-spotify > \.task,[^}]*background:#ffffff; color:#000000/);
 assert.match(tools,/\.studio-link\[data-studio-open="local-audio"\]\s*\{[^}]*background:var\(--desk-lime\)/);
});

test('fluted gradient is isolated to the dark landing hero and uses a real displacement map',()=>{
 const home=read('home.html'),css=read('home.css'),svg=read('assets/home-fluted-v1.svg');
 assert.match(home,/<div class="home-hero-shell">\s*<section class="home-hero"/);
 assert.match(home,/<\/section>\s*<\/div>\s*<section class="home-section" id="recursos"/);
 assert.ok(css.includes('html:not([data-vimo-theme="light"]) .home-hero-shell'));
 assert.ok(css.includes('url("/assets/home-fluted-v1.svg")'));
 assert.ok(svg.includes('feDisplacementMap'));
 assert.ok(svg.includes('xChannelSelector="R" yChannelSelector="G"'));
 assert.ok(svg.includes('data:image/png;base64,'));
 assert.ok(svg.includes('stop-color="#c6ff33"')&&svg.includes('stop-color="#7d39eb"'));
});
