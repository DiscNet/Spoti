import {consoleAction} from './admin-console.js';
import {isAvatarName,avatarType,validGifHeader,AVATAR_BYTES} from '../../profile-avatar.js';
import {isAdmin,adminOverview} from './roles.js';
import {imageUploadAction} from './image-upload.js';
import {apiKeyAction} from './api-keys.js';
import {resolveDocsRole} from './docs-access.js';
import {parseMembers} from './team.js';
import {loadManagedMembers,adminTeamAction} from './team-management.js';
// Store only the rotating refresh token in a host-only HttpOnly cookie.
// Access tokens are kept in memory by the account page.
const COOKIE='__Secure-vimo_refresh', PATH='/api/library-session', TTL=30*24*60*60;
const cookie=(value,age=TTL)=>COOKIE+'='+encodeURIComponent(value)+'; Path='+PATH+'; Max-Age='+age+'; HttpOnly; Secure; SameSite=Strict';
function readCookie(req){try{const part=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));return part?decodeURIComponent(part.slice(COOKIE.length+1)):''}catch{return ''}}
function validUser(u){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(u?.id||'')}
function profileUser(u){
 if(!validUser(u))return undefined;
 const fields=['vimo_display_name','vimo_team_public','vimo_team_avatar','vimo_team_cover','vimo_team_description','vimo_team_status','vimo_team_tags','vimo_team_admin','vimo_team_layout','vimo_team_frame','vimo_team_ornament','vimo_team_effect','vimo_team_plate','vimo_team_prefix','vimo_team_finish','vimo_team_name_font','vimo_team_intensity','vimo_bio','vimo_tagline','vimo_avatar','vimo_avatar_style','vimo_cover','vimo_accent','vimo_preset','vimo_shape','vimo_motion','vimo_view','vimo_sort'],meta={};
 for(const field of fields){const value=u.user_metadata?.[field];if(typeof value==='string'&&value.length<=256)meta[field]=value}
 return {id:u.id,user_metadata:meta};
}
function validToken(t){return typeof t==='string'&&t.length>=8&&t.length<=2048}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(!String(req.headers['content-type']||'').startsWith('application/json')||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return res.status(403).json({error:'Origem não permitida.'});
 const origin=req.headers.origin;
 if(origin){try{if(new URL(origin).host!==req.headers.host)return res.status(403).json({error:'Origem não permitida.'})}catch{return res.status(403).json({error:'Origem inválida.'})}}
 const action=req.body?.action;
 if(!['adopt','restore','logout','summary','docs-access','admin','team-list','team-search','team-add','team-remove','image-upload-list','image-upload-create','image-upload-delete','api-key-list','api-key-create','api-key-rotate','api-key-rename','api-key-revoke','admin-console-summary','admin-console-users','admin-console-keys','admin-console-features','admin-console-audit','admin-console-key-set','admin-console-user-set','admin-console-feature-set'].includes(action))return res.status(400).json({error:'Operação inválida.'});
 const existing=readCookie(req), token=action==='adopt'?req.body?.refresh_token:existing;
 if(action==='logout')res.setHeader('Set-Cookie',cookie('',0));
 if(!validToken(token))return action==='logout'?res.status(200).json({signedOut:true}):res.status(401).json({error:'Sessão não encontrada.'});
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,'');
 const key=(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key)return res.status(503).json({error:'Autenticação indisponível.'});
 try{
  const response=await fetch(url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:token}),signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
  if(!response.ok){
   if(response.status===400||response.status===401||response.status===403){if(action!=='adopt')res.setHeader('Set-Cookie',cookie('',0));return action==='logout'?res.status(200).json({signedOut:true}):res.status(401).json({error:'Sessão expirada.'})}
   return res.status(503).json({error:'Autenticação temporariamente indisponível.'})
  }
  const data=await response.json();
  if(!validToken(data.refresh_token)||typeof data.access_token!=='string')return res.status(503).json({error:'Resposta de autenticação inválida.'});
  if(action==='logout'){
   const out=await fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+data.access_token},signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
   if(!out.ok)return res.status(503).json({error:'Sessão local encerrada; revogação não confirmada.'});
   return res.status(200).json({signedOut:true})
  }
  res.setHeader('Set-Cookie',cookie(data.refresh_token));
  if(action==='docs-access'){
   let identity=data.user;
   if(!validUser(identity)){
    const result=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+data.access_token},signal:AbortSignal.timeout(6500),redirect:'error',cache:'no-store'});
    if(!result.ok)return res.status(503).json({error:'Não foi possível verificar a identidade.'});
    identity=await result.json();
   }
   const access=await resolveDocsRole(identity);
   if(!access.ok)return res.status(access.status).json({error:access.error});
   return res.status(200).json({role:access.role,access_token:data.access_token,expiresIn:Math.min(3600,Math.max(1,Number(data.expires_in)||300))});
  }
  if(action.startsWith('image-upload-')||action.startsWith('api-key-')){
   let identity=data.user;
   if(!validUser(identity)){
    const result=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+data.access_token},signal:AbortSignal.timeout(6500),redirect:'error',cache:'no-store'});
    if(!result.ok)return res.status(503).json({error:'Não foi possível verificar a conta.'});
    identity=await result.json();
   }
   if(!validUser(identity))return res.status(401).json({error:'Sessão inválida.'});
   return action.startsWith('api-key-')?await apiKeyAction(req,res,identity):await imageUploadAction(req,res,identity);
  }
  if(action==='admin'||action.startsWith('team-')||action.startsWith('admin-console-')){
   let identity=data.user;
   if(!validUser(identity)){
    const result=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+data.access_token},signal:AbortSignal.timeout(6500),redirect:'error',cache:'no-store'});
    if(!result.ok)return res.status(503).json({error:'Não foi possível verificar a identidade.'});
    identity=await result.json();
   }
   const overview=validUser(identity)?adminOverview(identity):null;
   if(!overview)return res.status(403).json({error:'Acesso exclusivo de administradores.'});
   if(action.startsWith('admin-console-'))return await consoleAction(req,res,identity);
   if(action!=='admin')return await adminTeamAction(req,res,identity,parseMembers(process.env.VIMO_TEAM_MEMBERS));
   return res.status(200).json(overview);
  }
  if(action==='summary'){
   // Use the actual authenticated user and their own RLS-protected username.
   // Never return access/refresh tokens or internal email addresses to the header.
   const headers={apikey:key,Authorization:'Bearer '+data.access_token};
   const get=path=>fetch(url+path,{headers,signal:AbortSignal.timeout(6500),redirect:'error',cache:'no-store'});
   // The successful Supabase refresh normally includes the authenticated user.
   // Fall back to /user only for providers that omit this object.
   let u=data.user;
   if(!validUser(u)){const identity=await get('/auth/v1/user');if(!identity.ok)return res.status(503).json({error:'Perfil temporariamente indisponível.'});u=await identity.json();}
   if(!/^[0-9a-f-]{36}$/i.test(u?.id||''))return res.status(503).json({error:'Perfil indisponível.'});
   const meta=u.user_metadata||{},name=typeof meta.vimo_display_name==='string'?meta.vimo_display_name.trim().slice(0,48):'';
   const shape=['round','soft','square'].includes(meta.vimo_shape)?meta.vimo_shape:'round';
   const avatarVersion=isAvatarName(meta.vimo_avatar)?u.id+'/'+meta.vimo_avatar:null;
   const unchanged=!!avatarVersion&&req.body?.cachedAvatarVersion===avatarVersion;
   const readAvatar=async()=>{
    if(!avatarVersion||unchanged)return null;
    try{
     const response=await get('/storage/v1/object/authenticated/vimo-library/'+encodeURIComponent(u.id)+'/image/'+encodeURIComponent(meta.vimo_avatar));
     const type=(response.headers.get('content-type')||'').split(';')[0];
     const length=Number(response.headers.get('content-length')||0);
     if(response.ok&&type===avatarType(meta.vimo_avatar)&&length<=AVATAR_BYTES){
      const reader=response.body.getReader();let total=0;const chunks=[];
      for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>AVATAR_BYTES){await reader.cancel();break}chunks.push(Buffer.from(value))}
      if(total>0&&total<=AVATAR_BYTES){const bytes=Buffer.concat(chunks);if(type!=='image/gif'||validGifHeader(bytes))return {type,base64:bytes.toString('base64')}}
     }
    }catch{/* Initials are the intentional fallback. */}
    return null
   };
   // RLS still enforces ownership; independent profile and avatar I/O overlap.
   const [rows,avatar]=await Promise.all([get('/rest/v1/vimo_usernames?select=username&user_id=eq.'+encodeURIComponent(u.id)),readAvatar()]);
   if(!rows.ok)return res.status(503).json({error:'Perfil temporariamente indisponível.'});
   const list=await rows.json(),username=Array.isArray(list)?list[0]?.username:null;
   if(!/^[a-z0-9_]{3,24}$/.test(username||''))return res.status(200).json({authenticated:true,complete:false});
   return res.status(200).json({authenticated:true,complete:true,username,name:name||username,isAdmin:isAdmin(u),shape,avatarVersion,avatarUnchanged:unchanged,avatar})
  }
  let member=null;
  if(validUser(data.user)){
   const uid=data.user.id.toLowerCase();
   member=parseMembers(process.env.VIMO_TEAM_MEMBERS).find(x=>x.userId===uid)||null;
   if(!member)member=(await loadManagedMembers()).members.find(x=>x.userId===uid)||null;
  }
  return res.status(200).json({access_token:data.access_token,profileUser:profileUser(data.user),isAdmin:validUser(data.user)&&isAdmin(data.user),teamMember:member?{kind:member.kind,role:member.role,description:member.description}:null})
 }catch{console.warn('vimo_session_unavailable');return res.status(503).json({error:'Autenticação temporariamente indisponível.'})}
}
