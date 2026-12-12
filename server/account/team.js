import {isAvatarName,avatarType,validGifHeader,AVATAR_BYTES} from '../../profile-avatar.js';
import {teamAppearance,validCoverName} from '../../team-card-model.js';
import {isAdmin} from './roles.js';
import {loadManagedMembers,mergeMembers} from './team-management.js';
// Server-only, curated membership. Use permanent account UUIDs, never a mutable username.
// Public card identifiers are independent slugs, not auth UUIDs.
export function parseMembers(raw){
 let input;try{input=JSON.parse(raw||'[]')}catch{return []}
 if(!Array.isArray(input))return [];
 const seen=new Set(),users=new Set(),out=[];let developer=false;
 for(const x of input.slice(0,16)){
  if(!x||typeof x.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,39}$/.test(x.id)||typeof x.userId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x.userId)||seen.has(x.id)||users.has(x.userId.toLowerCase()))continue;
  if(!['developer','collaborator'].includes(x.kind)||(x.kind==='developer'&&developer))continue;
  const role=typeof x.role==='string'?x.role.trim().slice(0,60):'';
  const description=typeof x.description==='string'?x.description.trim().slice(0,180):'';
  seen.add(x.id);users.add(x.userId.toLowerCase());if(x.kind==='developer')developer=true;
  out.push({id:x.id,userId:x.userId.toLowerCase(),kind:x.kind,role:x.kind==='developer'?'Desenvolvedor principal':role||'Colaborador',description});
 }
 return out;
}
export function publicMember(member,user,adminIds=process.env.VIMO_ADMIN_IDS){
 if(!member||user?.id?.toLowerCase()!==member.userId)return null;
 const m=user.user_metadata||{};
 // Membership is independent of optional public personal information.
 const shared=m.vimo_team_public==='yes'&&typeof m.vimo_display_name==='string'&&m.vimo_display_name.trim();
 if(!shared){
  const look=teamAppearance({});
  return {id:member.id,kind:member.kind,role:member.role,name:member.kind==='developer'?'Desenvolvedor principal':'Colaborador',description:member.description,avatarName:null,coverName:null,ornament:look.ornament,effect:look.effect,plate:look.plate,prefix:look.prefix,finish:look.finish,nameFont:look.nameFont,intensity:look.intensity,accent:look.accent,preset:look.preset,shape:look.shape,motion:look.motion,layout:look.layout,frame:look.frame,tags:[],status:'',admin:false};
 }
 const name=m.vimo_display_name.trim().slice(0,48);
 const avatarName=m.vimo_team_avatar==='yes'&&isAvatarName(m.vimo_avatar)?m.vimo_avatar:null;
 const look=teamAppearance(m),coverName=look.showCover&&validCoverName(m.vimo_cover)?m.vimo_cover:null;
 return {id:member.id,kind:member.kind,role:member.role,description:look.description||member.description,name,avatarName,coverName,ornament:look.ornament,effect:look.effect,plate:look.plate,prefix:look.prefix,finish:look.finish,nameFont:look.nameFont,intensity:look.intensity,accent:look.accent,preset:look.preset,shape:look.shape,motion:look.motion,layout:look.layout,frame:look.frame,tags:look.tags,status:look.status,admin:look.showAdmin&&isAdmin(user,adminIds)};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método inválido.'})}
 const fixed=parseMembers(process.env.VIMO_TEAM_MEMBERS),avatarRoute=req.query?.route==='team-avatar',coverRoute=req.query?.route==='team-cover',imageRoute=avatarRoute||coverRoute;
 const missing=()=>res.status(404).json({error:'Imagem indisponível.'});
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),secret=(process.env.SUPABASE_SERVER_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!secret.startsWith('sb_secret_'))return res.status(503).json({error:'Equipe indisponível.'});
 const get=path=>fetch(url+path,{headers:{apikey:secret},signal:AbortSignal.timeout(6500),redirect:'error',cache:'no-store'});
 async function load(member){
  const r=await get('/auth/v1/admin/users/'+encodeURIComponent(member.userId));
  if(r.status===404)return null;if(!r.ok)throw Error('Team profile unavailable');
  const data=await r.json();return publicMember(member,data.user||data);
 }
 try{
  const dynamic=imageRoute&&fixed.some(m=>m.id===req.query?.id)?{members:[]}:await loadManagedMembers();
  const members=mergeMembers(fixed,dynamic.members);
  if(!members.length)return imageRoute?missing():res.status(200).json({developer:null,collaborators:[]});
  if(imageRoute){
   const member=members.find(x=>x.id===req.query?.id);if(!member)return missing();
   const p=await load(member),filename=coverRoute?p?.coverName:p?.avatarName;if(!filename)return missing();
   const expected=coverRoute?(filename.endsWith('.webp')?'image/webp':'image/jpeg'):avatarType(filename);
   const r=await get('/storage/v1/object/authenticated/vimo-library/'+encodeURIComponent(member.userId)+'/image/'+encodeURIComponent(filename));
   const type=(r.headers.get('content-type')||'').split(';')[0];
   if(!r.ok||type!==expected||Number(r.headers.get('content-length')||0)>AVATAR_BYTES||!r.body)return missing();
   const reader=r.body.getReader(),chunks=[];let total=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>AVATAR_BYTES){await reader.cancel();return missing()}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
   const bytes=Buffer.concat(chunks);if(!bytes.length||type==='image/gif'&&!validGifHeader(bytes))return missing();
   res.setHeader('Content-Type',type);return res.status(200).send(bytes);
  }
  const profiles=[];
  for(let i=0;i<members.length;i+=4)profiles.push(...await Promise.all(members.slice(i,i+4).map(load)));
  // Do not leak userId, login username, email, private bio, storage name or auth metadata.
  const cards=profiles.filter(Boolean).map(p=>({name:p.name,kind:p.kind,role:p.role,description:p.description,avatar:p.avatarName?'/api/account?route=team-avatar&id='+encodeURIComponent(p.id):null,cover:p.coverName?'/api/account?route=team-cover&id='+encodeURIComponent(p.id):null,ornament:p.ornament,effect:p.effect,plate:p.plate,prefix:p.prefix,finish:p.finish,nameFont:p.nameFont,intensity:p.intensity,accent:p.accent,preset:p.preset,shape:p.shape,motion:p.motion,layout:p.layout,frame:p.frame,tags:p.tags,status:p.status,admin:p.admin}));
  return res.status(200).json({developer:cards.find(p=>p.kind==='developer')||null,collaborators:cards.filter(p=>p.kind==='collaborator')})
 }catch{return res.status(503).json({error:'Equipe temporariamente indisponível.'})}
}
