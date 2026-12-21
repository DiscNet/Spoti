import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Docs, API and Upload share the fixed developer identity without replacing functional scripts',()=>{
 for(const [file,section,script] of [['docs.html','docs','docs.js'],['api-dashboard.html','api','api-dashboard.js'],['upload.html','upload','upload.js']]){
  const html=read(file);
  assert.ok(html.includes('class="vimo-developer vimo-'+section+'"'));
  assert.ok(html.includes('/developer-ui.css?v=1')&&html.includes('/developer-motion.js?v=1'));
  assert.ok(html.includes('/'+script+'?'));
  assert.ok(!html.includes('data-accent-toggle'));
 }
 assert.ok(!read('home.html').includes('/developer-ui.css'));
 assert.ok(!read('index.html').includes('/developer-ui.css'));
 const css=read('developer-ui.css');
 for(const token of ['--dev-black:#000000','--dev-white:#ffffff','--dev-violet:#7d39eb','--dev-lime:#c6ff33'])assert.ok(css.includes(token),token);
 assert.ok(css.includes('url("/assets/home-fluted-v3.svg")'));
 assert.ok(read('assets/home-fluted-v3.svg').includes('feDisplacementMap'));
 assert.ok(css.includes('.vimo-api .keys-stats strong{color:var(--dev-accent)}'));
 assert.ok(css.includes('.vimo-upload .upload-drop{'));
 assert.match(css,/\.vimo-api \.keys-stats>div\{[^}]*border-top:1px solid var\(--dev-line\)[^}]*background:transparent/);
 assert.match(css,/\.vimo-upload \.upload-drop\{[^}]*border:1px dashed var\(--dev-accent\)/);
});
test('developer motion is bounded, respects user settings and never copies sensitive content',()=>{
 const js=read('developer-motion.js'),css=read('developer-ui.css');
 assert.doesNotThrow(()=>new Script(js));
 assert.ok(js.includes('animations.size>=(compact.matches?5:9)'));
 assert.ok(js.includes("localStorage.getItem('spoti.motion')==='paused'"));
 assert.ok(js.includes('prefers-reduced-motion: reduce')&&css.includes('prefers-reduced-motion:reduce'));
 assert.ok(css.includes('::details-content')&&css.includes('content-visibility 280ms allow-discrete'));
 assert.ok(js.includes("attributeFilter:['hidden']"));
 for(const forbidden of ['cloneNode(','innerHTML','fetch(','requestAnimationFrame(','preventDefault(','setInterval('])assert.ok(!js.includes(forbidden),forbidden);
});
