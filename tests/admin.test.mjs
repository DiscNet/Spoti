import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAdminIds,isAdmin,adminOverview} from '../server/account/roles.js';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const a='12345678-1234-1234-1234-123456789abc',b='abcdefab-1234-1234-1234-123456789abc';
test('stable UUID allowlist fails closed',()=>{
 assert.equal(parseAdminIds(a+','+b.toUpperCase()+','+a).size,2);assert.equal(parseAdminIds(a+',invalid').size,0);
 assert.equal(isAdmin({id:a},a),true);assert.equal(isAdmin({id:b,user_metadata:{admin:true,role:'administrator'}},a),false);assert.equal(isAdmin({id:a},''),false);assert.equal(isAdmin(null,a),false);
});
test('overview only returns nonsecret status',()=>{
 const env={VIMO_ADMIN_IDS:a,OKARUN_API_KEY:'secret-media',SUPABASE_SERVER_KEY:'sb_secret_private',VIMO_TEAM_MEMBERS:'private-config',VERCEL_GIT_COMMIT_SHA:'f'.repeat(40),VERCEL_ENV:'production'};
 const data=adminOverview({id:a,email:'private@example.org',user_metadata:{vimo_display_name:'Demo',private:'hidden'}},env);
 assert.equal(data.role,'administrator');assert.equal(data.configuration.media,true);assert.equal(data.deployment,'f'.repeat(12));assert.equal(adminOverview({id:b},env),null);
 for(const value of [a,'secret-media','sb_secret_private','private-config','private@example.org','hidden'])assert.ok(!JSON.stringify(data).includes(value));
});
test('server validates authorization and UI never caches admin role',()=>{
 const s=read('server/account/session.js'),h=read('account-header.js'),lib=read('library.js'),js=read('admin.js');
 assert.ok(s.indexOf("if(action==='admin'||action.startsWith('team-')||action.startsWith('admin-console-'))")>s.indexOf("res.setHeader('Set-Cookie',cookie(data.refresh_token))"));
 assert.ok(s.includes('adminOverview(identity)'));assert.ok(s.includes("if(!overview)return res.status(403)"));
 assert.ok(js.includes("JSON.stringify({action:'admin'})"));assert.ok(js.includes("r.status===403"));assert.ok(js.includes("data.role!=='administrator'"));
 assert.ok(h.includes('state.isAdmin===true'));assert.ok(!read('account-presentation.js').includes('isAdmin'));assert.ok(lib.includes("session?.isAdmin===true"));
 assert.ok(read('admin.html').includes('id="admin-content" hidden'));assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/admin'&&r.destination==='/admin.html'));
});
