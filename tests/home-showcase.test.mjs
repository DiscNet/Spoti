import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('homepage has a single landscape comparison with aligned image layers and native range',()=>{
 const h=read('home.html'),c=read('home-showcase.css'),js=read('home-showcase.js');
 assert.ok(h.includes('id="showcase-stage"')&&h.includes('id="showcase-original"')&&h.includes('id="showcase-result"'));
 assert.match(h,/<input type="range" id="showcase-range" min="0" max="100" value="50"/);
 assert.ok(c.includes('aspect-ratio:16/9')&&c.includes('clip-path:inset(0 calc(100% - var(--split)) 0 0)'));
 assert.ok(js.includes("range.addEventListener('input',sync)")&&js.includes('aria-valuetext'));
 assert.ok(js.includes('/assets/showcase/compare-before.webp')&&js.includes('/assets/showcase/compare-after.webp'));
 for(const p of ['compare-before.webp','compare-after.webp']){const data=readFileSync(new URL('../assets/showcase/'+p,import.meta.url));assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');assert.ok(data.length>100000)}
 assert.ok(!js.includes('requestAnimationFrame(')&&!js.includes('createImageBitmap('));
 assert.ok(js.includes("m.kind!=='browser-capture'"));
 assert.ok(!read('index.html').includes('home-showcase.js'));
});
