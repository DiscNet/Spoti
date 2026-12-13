import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {generateApiKey,apiKeyAction,authorizeApiKey} from '../server/account/api-keys.js';
const user={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},id='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const res=()=>({status(n){this.code=n;return this},json(v){this.body=v;return this}});
test('generated credentials use 256 bits and only the digest is sent to storage',async()=>{
 const a=generateApiKey(),b=generateApiKey();
 assert.match(a.secret,/^vimo_[0-9a-f]{64}$/);assert.notEqual(a.secret,b.secret);assert.equal(a.digest,createHash('sha256').update(a.secret).digest('hex'));
 const r=res();let received;
 await apiKeyAction({body:{action:'api-key-create',name:'App',userId:'attacker'}},r,user,async(name,p)=>{received=p;assert.equal(name,'vimo_api_key_manage');return {status:'ok',key:{id,name:'App',prefix:p.p_prefix,requests:0}}});
 assert.equal(r.code,201);assert.equal(received.p_user,user.id);assert.equal(received.p_hash,createHash('sha256').update(r.body.secret).digest('hex'));assert.ok(!JSON.stringify(received).includes(r.body.secret));assert.ok(!JSON.stringify(r.body.key).includes(received.p_hash));
});
test('list never returns key hashes or secrets, rotation scoped to account',async()=>{
 const row={id,name:'App',prefix:'vimo_12345678',requests:7,key_hash:'private',secret:'private'};
 const r=res();await apiKeyAction({body:{action:'api-key-list'}},r,user,async()=>({status:'ok',keys:[row]}));assert.equal(r.body.keys[0].requests,7);assert.ok(!('key_hash' in r.body.keys[0]));assert.ok(!('secret' in r.body.keys[0]));
 const rot=res();await apiKeyAction({body:{action:'api-key-rotate',id}},rot,user,async(n,p)=>{assert.equal(p.p_user,user.id);assert.equal(p.p_id,id);return {status:'missing'}});assert.equal(rot.code,404);assert.ok(!rot.body.secret);
});
test('BRAT requires a key validated and counted via atomic RPC',async()=>{
 for(const missing of [undefined,'',null,['a','b']])assert.equal((await authorizeApiKey(missing,()=>assert.fail('must not call'))).status,401);
 assert.equal((await authorizeApiKey('bad',()=>assert.fail('must not call'))).status,401);
 const k=generateApiKey();let calls=0;
 assert.equal((await authorizeApiKey(k.secret,async(n,p)=>{calls++;assert.equal(n,'vimo_api_key_use');assert.deepEqual(p,{p_hash:k.digest});return true})).ok,true);
 assert.equal(calls,1);assert.equal((await authorizeApiKey(k.secret,async()=>false)).status,401);
 assert.equal((await authorizeApiKey(k.secret,async()=>{throw Error()})).status,503);
});
test('SQL and routes are private and owner scoped',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const sql=read('api-keys-setup.sql');assert.ok(sql.includes('enable row level security'));assert.ok(sql.includes('where id=p_id and user_id=p_user'));assert.ok(sql.includes('requests=requests+1'));assert.ok(sql.includes('to service_role'));assert.ok(sql.includes('pg_advisory_xact_lock'));
 assert.ok(read('index.html').includes('href="/api" id="vimo-open-api"'));assert.ok(read('server/account/session.js').includes('await apiKeyAction(req,res,identity)'));assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/api'&&r.destination==='/api-dashboard.html'));
 assert.ok(read('api/brat.js').includes("authorizeApiKey(req.query?.apikey)"));
 assert.ok(!read('api/brat.js').includes("req.headers?.['x-api-key']"));
 assert.ok(read('docs.js').includes("u.searchParams.set('apikey',includeSecret?apiKey.value.trim():'SUA_API_KEY')"));
 assert.ok(read('docs.html').includes('<code>apikey</code> <span>*</span>'));
});
