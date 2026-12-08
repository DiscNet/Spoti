// Store only the rotating refresh token in a host-only HttpOnly cookie.
// Access tokens are kept in memory by the account page.
const COOKIE='__Secure-vimo_refresh', PATH='/api/library-session', TTL=30*24*60*60;
const cookie=(value,age=TTL)=>COOKIE+'='+encodeURIComponent(value)+'; Path='+PATH+'; Max-Age='+age+'; HttpOnly; Secure; SameSite=Strict';
function readCookie(req){try{const part=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));return part?decodeURIComponent(part.slice(COOKIE.length+1)):''}catch{return ''}}
function validToken(t){return typeof t==='string'&&t.length>=8&&t.length<=2048}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(!String(req.headers['content-type']||'').startsWith('application/json')||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return res.status(403).json({error:'Origem não permitida.'});
 const origin=req.headers.origin;
 if(origin){try{if(new URL(origin).host!==req.headers.host)return res.status(403).json({error:'Origem não permitida.'})}catch{return res.status(403).json({error:'Origem inválida.'})}}
 const action=req.body?.action;
 if(!['adopt','restore','logout'].includes(action))return res.status(400).json({error:'Operação inválida.'});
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
  return res.status(200).json({access_token:data.access_token})
 }catch{console.warn('vimo_session_unavailable');return res.status(503).json({error:'Autenticação temporariamente indisponível.'})}
}
