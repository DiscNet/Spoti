import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const lum=hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
test('home uses silver on black and keeps text and buttons legible',()=>{
 const css=read('home.css');
 for(const token of ['--home-black: #000000','--home-silver: #d4d9e1','--home-glint: #e9edf3','--home-primary: var(--home-silver)','--home-primary-ink: var(--home-black)'])assert.ok(css.includes(token),token);
 for(const ink of ['d4d9e1','a4aab4','939eae','aeb7c5']){
  assert.ok(ratio(ink,'000000')>=4.5);
  assert.ok(ratio(ink,'101115')>=4.5);
 }
 assert.ok(ratio('474c56','e4e8ed')>=4.5);
 for(const file of ['home.css','home.html','home-motion.css','home-effects.css','home-polish.css','home-showcase.css','home.js']){
  assert.doesNotMatch(read(file),/#(?:fff(?:fff)?|7d39eb|c6ff33|bba0ff)\b/i,file);
 }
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

test('resources, demo and closing panel stay dark while the workspace retains its own surfaces',()=>{
 const home=read('home.css'),tools=read('tools-ui.css');
 assert.match(home,/\.vimo-home :is\(#recursos, #demonstracoes\)\s*\{[^}]*background-color:var\(--home-black\);\s*color:var\(--home-ink\)/);
 assert.match(home,/\.home-end\s*\{[^}]*linear-gradient[^}]*color: var\(--home-silver\)/);
 assert.match(tools,/\.vimo-workspace #work-main :is\(#panel-spotify > \.task,[^}]*background:transparent;\s*border:none/);
 assert.match(tools,/\.vimo-workspace #work-main #panel-spotify \.studio-link\s*\{[^}]*border-bottom:1px solid var\(--desk-line\);[^}]*background:transparent/);
 assert.match(tools,/\.lab-drop\) > span:last-child\s*\{[^}]*background:var\(--desk-lime\)/);
});

test('dark hero bounds its raster budget, pauses off screen and has a static fallback',()=>{
 const home=read('home.html'),css=read('home.css'),js=read('home-fluted.js'),motion=read('home-motion.css');
 assert.match(home,/<div class="home-hero-shell">\s*<section class="home-hero"/);
 assert.ok(home.includes('class="home-fluted-toggle"'));
 assert.match(home,/home-fluted\.js\?v=\d+/);
 assert.match(css,/html\[data-vimo-theme="light"\].*\.home-fluted-lights.*display:none/);
 assert.ok(css.includes('repeating-linear-gradient'));
 assert.ok(js.includes('Math.min(2560,')&&js.includes('lastWidth === width'));
 assert.ok(js.includes('IntersectionObserver')&&js.includes('visibilitychange')&&js.includes('prefers-reduced-motion'));
 assert.ok(!js.includes('requestAnimationFrame('));
 assert.ok(css.includes('animation-play-state:paused'));
 assert.ok(motion.includes('data-motion="running"')&&motion.includes('animation-play-state:running'));
 for(const key of ['beam-sweep','glass-rise','wave-drift','crest-drift'])assert.ok(motion.includes('@keyframes '+key));
});
test('shared fluted asset preserves the original texture and displacement profile',()=>{
 const svg=read('assets/home-fluted-v3.svg'),old=read('assets/home-fluted-v1.svg');
 const profile=s=>s.match(/xlink:href="(data:image\/png;base64,[^"]+)"/)[1];
 assert.equal(profile(svg),profile(old));
 assert.ok(svg.includes('scale="220"'));
 assert.ok(svg.includes('xChannelSelector="R" yChannelSelector="G"'));
 assert.ok(svg.includes('mode="multiply"'));
 assert.ok(svg.includes('in="glass" stdDeviation="7"')&&svg.includes('in="glass" stdDeviation="32"'));
 assert.ok(svg.includes('mode="screen"'));
 assert.ok(svg.includes('L675 256 Q720 231 765 256 L1600 720'));
 assert.ok(svg.includes('stop-color="#c6ff33"')&&svg.includes('stop-color="#7d39eb"'));
});
