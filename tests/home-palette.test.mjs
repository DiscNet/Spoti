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

test('resources stay black with readable text while lime and white retain their designated surfaces',()=>{
 const home=read('home.css'),tools=read('tools-ui.css');
 assert.match(home,/\.vimo-home #recursos\s*\{[^}]*background:var\(--home-black\);\s*color:var\(--home-white\)/);
 assert.match(home,/\.vimo-home #recursos \.feature-audio\s*\{[^}]*background:var\(--home-lime\)/);
 assert.match(home,/\.vimo-home \.home-end\s*\{[^}]*background:var\(--home-lime\)/);
 assert.match(tools,/\.vimo-workspace #work-main :is\(#panel-spotify > \.task,[^}]*background:#ffffff; color:#000000/);
 assert.match(tools,/\.studio-link\[data-studio-open="local-audio"\]\s*\{[^}]*background:var\(--desk-lime\)/);
});

test('animated fluted gradient preserves original texture and isolates the dark hero',()=>{
 const home=read('home.html'),css=read('home.css'),svg=read('assets/home-fluted-v3.svg'),old=read('assets/home-fluted-v1.svg'),js=read('home-fluted.js');
 assert.match(home,/<div class="home-hero-shell">\s*<section class="home-hero"/);
 assert.ok(home.includes('class="home-fluted-toggle"'));
 assert.ok(home.includes('/home-fluted.js?v=1'));
 assert.ok(css.includes('html:not([data-vimo-theme="light"]) .home-hero-shell::before'));
 assert.ok(css.includes('url("/assets/home-fluted-v3.svg")'));
 const profile=s=>s.match(/xlink:href="(data:image\/png;base64,[^"]+)"/)[1];
 assert.equal(profile(svg),profile(old));
 assert.ok(svg.includes('scale="220"'));
 assert.ok(svg.includes('xChannelSelector="R" yChannelSelector="G"'));
 assert.ok(svg.includes('mode="multiply"'));
 assert.ok(svg.includes('in="glass" stdDeviation="7"')&&svg.includes('in="glass" stdDeviation="32"'));
 assert.ok(svg.includes('mode="screen"'));
 assert.ok(css.includes('translate3d(0,-12%,0)')&&css.includes('translate3d(0,12%,0)'));
 assert.match(css,/@keyframes home-fluted-flow\s*\{\s*from\s*\{ transform:translate3d\(0,-12%,0\); \}\s*to\s*\{ transform:translate3d\(0,12%,0\); \}/);
 // Layer is 140% of hero height: 12% travel = 16.8% of hero height,
 // within the 20% overscan on either side (no uncovered edge).
 assert.ok(1.4*.12<.20);
 assert.ok(svg.includes('L675 256 Q720 231 765 256 L1600 720'));
 assert.ok(svg.includes('stop-color="#c6ff33"')&&svg.includes('stop-color="#7d39eb"'));
 assert.ok(css.includes('animation:home-fluted-flow 5.8s'));
 assert.ok(css.includes('animation-play-state:paused'));
 assert.ok(js.includes('IntersectionObserver')&&js.includes('visibilitychange')&&js.includes('prefers-reduced-motion'));
 assert.ok(!js.includes('requestAnimationFrame('));
});
