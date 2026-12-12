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
 assert.ok(home.includes('id="community-podium"'));assert.ok(home.includes('name="vimo-build" content="__VIMO_BUILD__"'));
 for(const match of home.matchAll(/\/ferramentas\?tool=([a-z-]+)/g))assert.ok(tools.includes('data-tool="'+match[1]+'"'));
});
test('community is opt-in and publishes only alias and bounded points',()=>{
 const sql=read('community-setup.sql'),api=read('server/account/community.js'),activity=read('community-activity.js');
 assert.ok(sql.includes('enabled boolean not null default false'));assert.ok(sql.includes('primary key(user_id,day)'));
 assert.ok(sql.includes('where p.enabled'));assert.ok(sql.includes('delete from public.vimo_community_days where user_id=uid;'));
 assert.ok(sql.includes("jsonb_build_object('alias',alias,'points',points)"));
 assert.ok(!api.includes('SUPABASE_SERVER_KEY'));assert.ok(api.includes('map(x=>({alias:alias(x),points:x.points}))'));
 assert.ok(activity.includes("JSON.stringify({action:'activity'})"));assert.ok(activity.includes("e.isTrusted"));
 assert.ok(read('perfil.html').includes('id="community-enabled" type="checkbox" disabled'));
});
test('owner is configured separately from user-editable preferences',()=>{
 const sql=read('community-setup.sql');
 assert.ok(sql.includes('vimo_community_owner'));assert.ok(sql.includes('revoke all on public.vimo_community_profiles,public.vimo_community_days,public.vimo_community_owner'));
 assert.ok(sql.includes('not exists(select 1 from public.vimo_community_owner'));assert.ok(!sql.includes('grant insert on public.vimo_community_owner'));
});
