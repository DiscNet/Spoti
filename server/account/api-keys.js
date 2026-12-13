import {randomBytes,createHash} from 'node:crypto';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY=/^vimo_[a-f0-9]{64}$/;
const hash=value=>createHash('sha256').update(value).digest('hex');
export function generateApiKey(){
 const secret='vimo_'+randomBytes(32).toString('hex');
 return {secret,digest:hash(secret),prefix:secret.slice(0,13)};
}
export function makeKeyRpc(env=process.env,request=fetch){
 const url=String(env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=String(env.SUPABASE_SERVER_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key.startsWith('sb_secret_'))throw Error('key_config');
 return async(name,payload)=>{
  if(!['vimo_api_key_manage','vimo_api_key_use'].includes(name))throw Error('key_rpc');
  const r=await request(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(5000),redirect:'error',cache:'no-store'});
  if(!r.ok)throw Error('key_database_unavailable');
  return r.json();
 };
}
function view(row){
 if(!row||!UUID.test(row.id||'')||typeof row.name!=='string'||!/^vimo_[a-f0-9]{8}$/.test(row.prefix||''))throw Error('key_response');
 const requests=Number(row.requests);if(!Number.isSafeInteger(requests)||requests<0)throw Error('key_response');
 return {id:row.id,name:row.name.slice(0,48),prefix:row.prefix,createdAt:row.createdAt,rotatedAt:row.rotatedAt||null,lastUsedAt:row.lastUsedAt||null,requests};
}
export async function apiKeyAction(req,res,identity,rpc){
 const reply=(code,data)=>res.status(code).json(data);
 if(!UUID.test(identity?.id||''))return reply(401,{error:'Sessão inválida.'});
 const action=String(req.body?.action||'').replace(/^api-key-/,'');
 if(!['list','create','rotate','rename','revoke'].includes(action))return reply(400,{error:'Operação inválida.'});
 const payload={p_action:action,p_user:identity.id};
 if(['rotate','rename','revoke'].includes(action)){
  if(typeof req.body?.id!=='string'||!UUID.test(req.body.id))return reply(400,{error:'Chave inválida.'});
  payload.p_id=req.body.id;
 }
 if(['create','rename'].includes(action)){
  const name=typeof req.body?.name==='string'?req.body.name.trim():'';
  if(!name||name.length>48)return reply(400,{error:'Informe um nome de até 48 caracteres.'});
  payload.p_name=name;
 }
 let secret;
 if(action==='create'||action==='rotate'){const created=generateApiKey();secret=created.secret;payload.p_hash=created.digest;payload.p_prefix=created.prefix}
 try{
  const result=await (rpc||makeKeyRpc())('vimo_api_key_manage',payload);
  if(result?.status==='full')return reply(409,{error:'Limite de cinco chaves por conta atingido.'});
  if(result?.status==='missing')return reply(404,{error:'Chave não encontrada.'});
  if(result?.status!=='ok')throw Error('key_response');
  if(action==='list'){if(!Array.isArray(result.keys))throw Error('key_response');return reply(200,{keys:result.keys.map(view),limit:5})}
  if(action==='revoke')return reply(200,{revoked:true});
  return reply(action==='create'?201:200,{key:view(result.key),...(secret?{secret}:{})});
 }catch{console.warn('vimo_api_key_management_unavailable');return reply(503,{error:'Gerenciamento indisponível. Confira a instalação de api-keys-setup.sql no Supabase.'})}
}
export async function authorizeApiKey(raw,rpc){
 if(raw===undefined||raw==='')return {ok:false,status:401,error:'Parâmetro obrigatório: apikey.'};
 if(typeof raw!=='string'||!KEY.test(raw))return {ok:false,status:401,error:'API Key inválida.'};
 try{
  const valid=await (rpc||makeKeyRpc())('vimo_api_key_use',{p_hash:hash(raw)});
  return valid===true?{ok:true,anonymous:false}:{ok:false,status:401,error:'API Key inválida ou revogada.'};
 }catch{console.warn('vimo_api_key_validation_unavailable');return {ok:false,status:503,error:'Validação de API Key indisponível.'}}
}
