import assert from 'node:assert/strict';
// Replace only the remote dependencies. Production authorization remains real.
export function mockFeatureService(feature){
 const oldFetch=globalThis.fetch,keys=['SUPABASE_URL','SUPABASE_SERVER_KEY'],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 process.env.SUPABASE_URL='https://fixture.supabase.co';process.env.SUPABASE_SERVER_KEY='sb_secret_fixture_only';
 let checks=0,mode='enabled',upstream=()=>assert.fail('Unexpected upstream call');
 globalThis.fetch=async(input,options)=>{
  const url=new URL(input);
  if(url.origin==='https://fixture.supabase.co'){
   assert.equal(url.pathname,'/rest/v1/rpc/vimo_admin_feature_enabled');assert.equal(options.method,'POST');assert.equal(options.headers.apikey,'sb_secret_fixture_only');assert.deepEqual(JSON.parse(options.body),{p_feature:feature});checks++;
   if(mode==='unavailable')return new Response('{}',{status:503});
   return new Response(JSON.stringify(mode==='enabled'),{headers:{'content-type':'application/json'}});
  }
  assert.equal(url.origin,'https://api.okarunsystem.com.br');
  return upstream(url,options);
 };
 return {get checks(){return checks},set mode(v){mode=v},set upstream(v){upstream=v},restore(){globalThis.fetch=oldFetch;for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}}};
}
