import { randomUUID } from 'node:crypto';
// The private email lookup is server-only. Supabase Auth verifies passwords.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Formato inválido.'});
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,'');
 const publicKey=(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'').trim();
 const secret=(process.env.SUPABASE_SERVER_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!publicKey||!secret.startsWith('sb_secret_'))return res.status(503).json({error:'Login por usuário aguardando configuração.'});
 const body=req.body||{},username=typeof body.username==='string'?body.username.trim().toLowerCase():'',password=body.password;
 const invalid=()=>res.status(401).json({error:'Usuário ou senha incorretos. Confira também a confirmação da conta.'});
 if(!/^[a-z0-9_]{3,24}$/.test(username)||typeof password!=='string'||password.length<1||password.length>128)return invalid();
 try{
  const rpc=await fetch(url+'/rest/v1/rpc/vimo_login_email',{method:'POST',headers:{apikey:secret,'Content-Type':'application/json'},body:JSON.stringify({p_username:username}),signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
  if(!rpc.ok){console.warn('vimo_login_lookup_failed',rpc.status);return res.status(503).json({error:'Login por usuário indisponível. Confira a migração do Supabase.'})}
  const email=await rpc.json();
  const known=typeof email==='string'&&email.includes('@');
  const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:known?email:randomUUID()+'@invalid.example',password}),signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
  if(!login.ok||!known){let code='';try{const d=await login.json();code=String(d.error_code||d.code||'')}catch{};console.warn('vimo_login_rejected',{mapping:known?'found':'missing_or_unconfirmed',status:login.status,code:/^[a-z0-9_]{1,64}$/.test(code)?code:'unknown'})}
  if(login.status===429)return res.status(429).json({error:'Muitas tentativas. Tente mais tarde.'});
  if(login.status>=500)return res.status(503).json({error:'Autenticação temporariamente indisponível.'});
  if(!login.ok||!known)return invalid();
  const result=await login.json();
  if(!result.access_token||!result.refresh_token)return invalid();
  return res.status(200).json({access_token:result.access_token,refresh_token:result.refresh_token});
 }catch{console.warn('vimo_login_unavailable');return res.status(503).json({error:'Autenticação temporariamente indisponível.'})}
}
