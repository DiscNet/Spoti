import { createHmac, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
// A server-created, non-user-supplied internal identifier. No mailbox is required.
// Never log credentials, API keys, email aliases or raw provider responses.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Formato inválido.'});
 if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return res.status(403).json({error:'Origem não permitida.'});
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,'');
 const secret=(process.env.SUPABASE_SERVER_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!secret.startsWith('sb_secret_'))return res.status(503).json({error:'Cadastro aguardando configuração do servidor.'});
 const body=req.body||{},username=typeof body.username==='string'?body.username.trim().toLowerCase():'',password=body.password;
 if(!/^[a-z0-9_]{3,24}$/.test(username))return res.status(400).json({error:'Use de 3 a 24 letras sem acentos, números ou _.'});
 if(typeof password!=='string'||password.length<8||Buffer.byteLength(password,'utf8')>72||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))return res.status(400).json({error:'A senha precisa ter pelo menos 8 caracteres, letras e números (máximo 72 bytes).'});
 // Vercel overwrites the forwarded IP. Fail closed if it is unavailable.
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0].trim();
 if(!isIP(ip))return res.status(503).json({error:'Não foi possível validar a conexão. Tente mais tarde.'});
 const client=createHmac('sha256',secret).update('vimo-signup:'+ip).digest('hex');
 const call=(path,data)=>fetch(url+path,{method:'POST',headers:{apikey:secret,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000),redirect:'error',cache:'no-store'});
 try{
  const gate=await call('/rest/v1/rpc/vimo_signup_gate',{p_client:client,p_username:username});
  if(!gate.ok){console.warn('vimo_signup_gate_failed',gate.status);return res.status(503).json({error:'Cadastro aguardando a configuração SQL do Supabase.'})}
  const result=await gate.json();
  if(result==='limited')return res.status(429).json({error:'Limite de cadastros atingido. Tente mais tarde.'});
  if(result==='taken')return res.status(409).json({error:'Este nome de usuário já está em uso.'});
  if(result!=='allowed')return res.status(503).json({error:'Cadastro aguardando configuração do banco.'});
  const email=randomUUID()+'@accounts.vimobr.space';
  const created=await call('/auth/v1/admin/users',{email,password,email_confirm:true,user_metadata:{vimo_username:username},app_metadata:{vimo_internal_account:true}});
  if(!created.ok){
   let code='';try{const d=await created.json();code=String(d.error_code||d.code||'')}catch{}
   console.warn('vimo_signup_create_failed',created.status,/^[a-z0-9_]{1,64}$/.test(code)?code:'unknown');
   if(created.status===429)return res.status(429).json({error:'Muitas tentativas. Tente mais tarde.'});
   if(code==='weak_password')return res.status(400).json({error:'A senha não atende aos requisitos do Supabase.'});
   if(code==='email_exists'||code==='user_already_exists')return res.status(409).json({error:'Não foi possível reservar o usuário. Tente outro nome.'});
   return res.status(created.status>=500?503:400).json({error:created.status>=500?'Não foi possível criar a conta. Confira o SQL e os logs do Supabase.':'Não foi possível criar a conta. Confira o nome e os requisitos da senha.'});
  }
  return res.status(201).json({created:true});
 }catch{console.warn('vimo_signup_unavailable');return res.status(503).json({error:'Cadastro temporariamente indisponível. Tente mais tarde.'})}
}
