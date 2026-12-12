import {isAdmin} from './roles.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function managedMembers(rows){
 if(!Array.isArray(rows))return [];
 return rows.slice(0,16).filter(r=>UUID.test(r?.user_id||'')&&UUID.test(r?.public_id||'')).map(r=>({id:'c-'+r.public_id.toLowerCase(),userId:r.user_id.toLowerCase(),kind:'collaborator',role:'Colaborador',description:'Contribui para o VimoBr.',username:clean(r.username,24),nickname:clean(r.nickname,48)}));
}
export function mergeMembers(fixed,managed){
 const ids=new Set(fixed.map(m=>m.id)),users=new Set(fixed.map(m=>m.userId)),out=[...fixed];
 for(const m of managed){if(ids.has(m.id)||users.has(m.userId))continue;ids.add(m.id);users.add(m.userId);out.push(m)}return out;
}
function rpcClient(env=process.env,fetcher=fetch){
 const url=(env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(env.SUPABASE_SERVER_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key.startsWith('sb_secret_'))throw Error('directory_config');
 return async(name,body={})=>{
  const r=await fetcher(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(5000),redirect:'error',cache:'no-store'});
  if(!r.ok)throw Error('directory_unavailable');return r.json();
 }
}
export async function loadManagedMembers(env=process.env,fetcher=fetch){
 try{return {configured:true,members:managedMembers(await rpcClient(env,fetcher)('vimo_team_list'))}}catch{return {configured:false,members:[]}}
}
export async function adminTeamAction(req,res,identity,fixed,env=process.env,fetcher=fetch){
 if(!isAdmin(identity,env.VIMO_ADMIN_IDS))return res.status(403).json({error:'Acesso exclusivo de administradores.'});
 const action=req.body?.action,locked=new Set(fixed.map(m=>m.userId));
 const fixedView=fixed.map(m=>({userId:m.userId,name:m.role,role:m.role,locked:true}));
 try{
  const rpc=rpcClient(env,fetcher);
  if(action==='team-list'){
   const managed=managedMembers(await rpc('vimo_team_list'));
   return res.status(200).json({members:[...fixedView,...managed.filter(m=>!locked.has(m.userId)).map(m=>({userId:m.userId,name:m.nickname||m.username||'Colaborador',username:m.username,role:m.role,locked:false}))],configured:true});
  }
  if(action==='team-search'){
   const query=clean(req.body?.query,48).replace(/^@/,'').trim();
   if(query.length<2)return res.status(400).json({error:'Digite pelo menos dois caracteres.'});
   const [rows,list]=await Promise.all([rpc('vimo_team_directory',{p_query:query}),rpc('vimo_team_list')]);
   const existing=new Set([...locked,...managedMembers(list).map(m=>m.userId)]);
   return res.status(200).json({users:(Array.isArray(rows)?rows:[]).slice(0,20).filter(r=>UUID.test(r?.user_id||'')&&/^[a-z0-9_]{3,24}$/.test(r.username||'')).map(r=>({userId:r.user_id.toLowerCase(),username:r.username,name:clean(r.nickname,48)||r.username,member:existing.has(r.user_id.toLowerCase())}))});
  }
  if(action==='team-add'||action==='team-remove'){
   const userId=typeof req.body?.userId==='string'?req.body.userId.toLowerCase():'';
   if(!UUID.test(userId))return res.status(400).json({error:'Conta inválida.'});
   if(locked.has(userId))return res.status(409).json({error:'Este integrante é definido na Vercel.'});
   const result=await rpc('vimo_team_change',{p_user_id:userId,p_add:action==='team-add',p_actor:identity.id});
   if(result==='full')return res.status(409).json({error:'Limite de 16 colaboradores atingido.'});
   if(result==='missing')return res.status(404).json({error:'Conta não encontrada.'});
   if(!['added','already','removed'].includes(result))throw Error('directory_change');
   return res.status(200).json({status:result});
  }
  return res.status(400).json({error:'Operação inválida.'});
 }catch{return res.status(503).json({error:'Gerenciamento indisponível. Confira team-management.sql no Supabase.',configured:false,members:fixedView})}
}
