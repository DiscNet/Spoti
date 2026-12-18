import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {authorizeDocsAccess,resolveDocsRole} from '../server/account/docs-access.js';
const admin='11111111-1111-1111-1111-111111111111',dev='22222222-2222-2222-2222-222222222222',collab='33333333-3333-3333-3333-333333333333',ordinary='44444444-4444-4444-4444-444444444444',pub='55555555-5555-5555-5555-555555555555';
const env={VERCEL:'1',VIMO_ADMIN_IDS:admin,VIMO_TEAM_MEMBERS:JSON.stringify([{id:'dev',userId:dev,kind:'developer'}]),SUPABASE_URL:'https://demo.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SERVER_KEY:'sb_secret_test'};
const req={method:'POST',headers:{origin:'https://www.vimobr.space',host:'www.vimobr.space','sec-fetch-site':'same-origin',authorization:'Bearer aaa.bbb.ccc'}};
const response=(body,status=200)=>({ok:status===200,status,json:async()=>body});
function provider(id,members=[{user_id:collab,public_id:pub}]){
 return async(url,opts)=>{
  if(url.endsWith('/auth/v1/user')){assert.equal(opts.headers.Authorization,'Bearer aaa.bbb.ccc');return response({id,user_metadata:{role:'administrator',vimo_team_admin:'yes'}})}
  assert.ok(url.endsWith('/rpc/vimo_team_list'));assert.equal(opts.headers.apikey,env.SUPABASE_SERVER_KEY);return response(members);
 };
}
test('team Docs access uses authenticated UUID and current membership, not mutable metadata',async()=>{
 for(const [id,role] of [[admin,'administrator'],[dev,'developer'],[collab,'collaborator']])assert.deepEqual(await authorizeDocsAccess(req,{env,request:provider(id)}),{ok:true,role});
 assert.equal((await authorizeDocsAccess(req,{env,request:provider(ordinary)})).status,403);
 assert.equal((await authorizeDocsAccess(req,{env,request:provider(collab,[])})).status,403);
 assert.equal((await resolveDocsRole({id:ordinary,user_metadata:{role:'administrator'}},env,async()=>{throw Error()})).status,503);
});
test('invalid token, cross-site, missing origin and GET cannot enter Docs auth path',async()=>{
 for(const invalid of [{...req,method:'GET'},{...req,headers:{...req.headers,origin:'https://evil.example'}},{...req,headers:{...req.headers,origin:undefined}},{...req,headers:{...req.headers,'sec-fetch-site':'cross-site'}},{...req,headers:{...req.headers,authorization:'Bearer forged'}}]){
  const r=await authorizeDocsAccess(invalid,{env,request:()=>assert.fail('must not reach provider')});assert.equal(r.ok,false);
 }
 assert.equal((await authorizeDocsAccess(req,{env,request:async()=>response({},401)})).status,401);
});
test('external GET preserves API key validation, internal POST verifies session before rendering',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const api=read('api/brat.js'),docs=read('docs.js'),html=read('docs.html');
 assert.ok(api.includes('internal?await authorizeDocsAccess(req):await authorizeApiKey(req.query?.apikey)'));
 assert.ok(api.indexOf('await authorizeDocsAccess')<api.indexOf('await renderWelcomeCompact'));
 assert.ok(api.includes('if(!auth.ok)return res.status(auth.status)'));
 assert.ok(docs.includes("params.delete('apikey')"));
 assert.ok(docs.includes("Authorization:'Bearer '+token"));
 assert.equal((html.match(/class="docs-key-group"/g)||[]).length,(html.match(/<details class="docs-route"/g)||[]).length);
 assert.equal((html.match(/data-download-path="/g)||[]).length,11);
 for(const action of ["search","dl","play"]){assert.ok(html.includes(`id="spotify-${action}-key"`));assert.ok(html.includes(`id="spotify-${action}-form"`));}
});
