import {isAdmin} from './roles.js';
import {parseMembers} from './team.js';
import {loadManagedMembers} from './team-management.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(status,error)=>({ok:false,status,error});
export async function resolveDocsRole(user,env=process.env,request=fetch){
 if(!UUID.test(user?.id||''))return fail(401,'Sessão inválida.');
 if(isAdmin(user,env.VIMO_ADMIN_IDS))return {ok:true,role:'administrator'};
 const uid=user.id.toLowerCase();
 const fixed=parseMembers(env.VIMO_TEAM_MEMBERS).find(x=>x.userId===uid);
 if(fixed)return {ok:true,role:fixed.kind};
 const managed=await loadManagedMembers(env,request);
 if(!managed.configured)return fail(503,'Não foi possível verificar a equipe.');
 return managed.members.some(x=>x.userId===uid)?{ok:true,role:'collaborator'}:fail(403,'Acesso pela sessão exclusivo da equipe. Use uma API Key.');
}
// Browser console requests use POST with a verified session, not a public GET without a key.
export async function authorizeDocsAccess(req,{env=process.env,request=fetch}={}){
 const headers=req.headers||{};
 if(req.method!=='POST'||typeof headers.origin!=='string'||!headers.host||headers['sec-fetch-site']&&headers['sec-fetch-site']!=='same-origin')return fail(403,'Origem não permitida.');
 try{const origin=new URL(headers.origin);if(origin.origin!==headers.origin||origin.host!==headers.host||!(origin.protocol==='https:'||!env.VERCEL&&origin.protocol==='http:'))return fail(403,'Origem não permitida.')}catch{return fail(403,'Origem não permitida.')}
 const auth=headers.authorization;
 if(typeof auth!=='string'||auth.length>4096||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return fail(401,'Sessão não encontrada.');
 const url=String(env.SUPABASE_URL||'').trim().replace(/\/$/,'');
 const key=String(env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key)return fail(503,'Autenticação indisponível.');
 try{
  const r=await request(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(6500),redirect:'error',cache:'no-store'});
  if(r.status===401||r.status===403)return fail(401,'Sessão expirada.');
  if(!r.ok)return fail(503,'Autenticação temporariamente indisponível.');
  return await resolveDocsRole(await r.json(),env,request);
 }catch{return fail(503,'Autenticação temporariamente indisponível.')}
}
