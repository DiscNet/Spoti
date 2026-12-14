import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('motion assets are scoped to tools and syntactically valid',()=>{
 const html=read('index.html'),home=read('home.html'),js=read('tools-motion.js'),css=read('tools-motion.css');
 assert.ok(html.includes('/tools-motion.js?v=1')&&html.includes('/tools-motion.css?v=1'));
 assert.ok(!home.includes('/tools-motion.'));
 assert.doesNotThrow(()=>new Script(js));assert.doesNotThrow(()=>new Script(read('tools.js')));
 assert.ok(js.includes('pointercancel')&&js.includes('lostpointercapture'));
 assert.ok(js.includes("prefers-reduced-motion: reduce")&&js.includes('spoti:motion'));
 assert.ok(css.includes('overlay 240ms allow-discrete')&&css.includes('@starting-style'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(js.includes('effects.size>=5')&&js.includes('animations.size>=24'));
 assert.ok(!js.includes('preventDefault(')&&!js.includes('stopPropagation(')&&!js.includes('requestAnimationFrame('));
});
test('navigation retains synchronous open API, cancels stale exits and reveals real results',()=>{
 const js=read('tools.js'),motion=read('tools-motion.js');
 assert.match(js,/open:id=>\{[^}]+activate\(t\);return true/);
 assert.ok(js.includes('pendingExit!==exit')&&js.includes('cancelExit()'));
 assert.ok(js.includes('animation.finished.then(complete,complete)'));
 assert.ok(js.includes('window.VimoToolMotion?.stop(panel)'));
 assert.ok(motion.includes("record.attributeName==='hidden'")&&motion.includes('el.matches(results)'));
 assert.ok(motion.includes('group.size<7'));
});
