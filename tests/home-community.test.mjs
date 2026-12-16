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
 for(const match of home.matchAll(/\/ferramentas\?tool=([a-z0-9-]+)(?=["&#])/g))assert.ok(tools.includes('data-tool="'+match[1]+'"'),'Unknown tool: '+match[1]);
});

test('membership is independent of personal publication',()=>{
 const html=read('home.html'),js=read('home.js'),server=read('server/account/team.js'),profile=read('perfil.html');
 assert.ok(html.includes('Desenvolvedor principal'));assert.ok(html.includes('Colaboradores'));
 assert.ok(js.includes("fetch('/api/account?route=team'"));
 assert.ok(server.includes("process.env.VIMO_TEAM_MEMBERS"));
 assert.ok(server.includes("m.vimo_team_public==='yes'"));assert.ok(server.includes("if(!shared)"));
 assert.ok(server.includes("m.vimo_team_avatar==='yes'"));
 assert.ok(server.includes('profiles.filter(Boolean).map(p=>({name:p.name,kind:p.kind,role:p.role,description:p.description,avatar:'));
 assert.ok(profile.includes('id="profile-team-visibility"'));assert.ok(!profile.includes('id="profile-team-public"'));assert.ok(!profile.includes('id="profile-team-avatar"'));
 assert.ok(!html.includes('community-podium'));assert.ok(!read('index.html').includes('community-activity.js'));
});
test('login username rename is authenticated, unique, and preserves user UUID',()=>{
 const sql=read('username-rename.sql'),lib=read('library.js');
 assert.ok(sql.includes('uid uuid:=auth.uid()'));assert.ok(sql.includes('where user_id=uid'));
 assert.ok(sql.includes('exception when unique_violation'));assert.ok(sql.includes('grant execute on function public.vimo_rename_username(text) to authenticated'));
 assert.ok(lib.includes("profileUsername=name;"));assert.ok(lib.includes("announceAccount('profile')"));
 assert.ok(read('perfil.html').includes('id="rename-form"'));
});

test('numeric tool identifiers are validated in full',()=>{
 const home=read('home.html'),tools=read('index.html');
 const ids=[...home.matchAll(/\/ferramentas\?tool=([a-z0-9-]+)(?=["&#])/g)].map(m=>m[1]);
 for(const id of ['n64','ps2']){assert.ok(ids.includes(id),id);assert.ok(tools.includes('data-tool="'+id+'"'),id);}
});
