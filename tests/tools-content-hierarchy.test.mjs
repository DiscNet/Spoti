import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('tools avoid ornamental labels while preserving meaningful content and accessible controls',()=>{
 const work=html.slice(html.indexOf('id="work-main"'));
 assert.doesNotMatch(work,/class="(?:lg-kicker|ps2-eyebrow|console-slash|lg-meta-separator|lg-copy-format|nick-preview-decoration)"/);
 assert.doesNotMatch(work,/class="lab-kicker">[^<]*<\/span><h[12]/);
 assert.ok(work.includes('id="lg-copy-label">Copiar efeito para IA'));
 assert.ok(work.includes('id="lg-x"')&&work.includes('id="lg-y"'));
 assert.ok(work.includes('até 100 MiB e 5 min'));
 assert.ok(work.includes('Não envie gravações privadas.'));
 assert.ok(work.includes('0:00 / 0:00')&&work.includes('0 / 800'));
});
