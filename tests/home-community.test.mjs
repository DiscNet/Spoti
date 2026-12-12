import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('root is landing; existing tools and diagnostic routes remain available',()=>{
 const build=read('scripts/build-site.mjs'),cfg=JSON.parse(read('vercel.json')),home=read('home.html'),tools=read('index.html');
 assert.ok(build.includes("copyFile(join(out,'home.html'),join(out,'index.html'))"));
 assert.ok(build.includes("copyFile(join(out,'index.html'),join(out,'ferramentas.html'))"));
 assert.ok(cfg.rewrites.some(r=>r.source==='/ferramentas'&&r.destination==='/ferramentas.html'));
 assert.ok(cfg.rewrites.some(r=>r.source==='/diagnostico'&&r.destination==='/ferramentas.html'));
 assert.ok(home.includes('id="team-members"'));assert.ok(home.includes('name="vimo-build" content="__VIMO_BUILD__"'));
 for(const match of home.matchAll(/\/ferramentas\?tool=([a-z-]+)/g))assert.ok(tools.includes('data-tool="'+match[1]+'"'));
});

test('team credits are curated, independent of private profiles and usage tracking',()=>{
 const html=read('home.html'),js=read('home.js'),credits=read('team-credits.js');
 assert.ok(html.includes('Desenvolvedor principal'));assert.ok(html.includes('Colaboradores'));
 assert.ok(html.includes('Nenhum colaborador anunciado'));assert.ok(credits.includes('confirmed:false'));
 assert.ok(js.includes("import {team} from './team-credits.js?v=1'"));
 assert.ok(!js.includes('fetch('));assert.ok(!html.includes('community-podium'));
 assert.ok(!read('index.html').includes('community-activity.js'));
 assert.ok(!read('perfil.html').includes('community-settings'));
 assert.ok(!read('server/account/session.js').includes("action==='activity'"));
 assert.ok(!read('api/account.js').includes('community.js'));
});
