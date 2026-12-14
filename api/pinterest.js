import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
const MAX_IMAGE=4_000_000,MAX_JSON=1_500_000;
const allowedTypes=new Set(['image/jpeg','image/png','image/webp']);
export function pinImage(value){
 if(typeof value!=='string'||value.length>1600)return null;
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.port||u.username||u.password)return null;
  if(u.hostname==='i.pinimg.com'&&/^\/(?:originals|\d{2,4}x(?:\d{2,4})?)\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,64}\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname))return u.origin+u.pathname;
  return null;
 }catch{return null}
}
export function extractImages(payload,key=''){
 if(payload?.success===false||payload?.status===false||payload?.error)return [];
 const results=[],seen=new Set();
 function add(raw){
  if(typeof raw!=='string'||(key&&raw.includes(key)))return;
  const url=pinImage(raw);if(!url)return;
  const id=new URL(url).pathname.split('/').at(-1).toLowerCase();if(seen.has(id))return;
  seen.add(id);const thumb=new URL(url);if(thumb.hostname==='i.pinimg.com')thumb.pathname=thumb.pathname.replace(/^\/[^/]+\//,'/236x/');results.push({url,thumbnail:thumb.href});
 }
 function walk(v,depth=0){
  if(!v||depth>8||results.length>=7)return;
  if(typeof v==='string'){add(v);return;}
  if(Array.isArray(v)){for(const item of v.slice(0,60)){walk(item,depth+1);if(results.length>=7)break;}return;}
  if(typeof v!=='object')return;
  // Prefer full-size source, then recognized image/result wrappers.
  for(const k of ['arquivo','original','originals','orig','image','image_url','imageUrl','image_link','imageLink','image_src','imageSrc','url','src','link','hd','large','images','thumbnail','thumb','result','results','data','items','pins','medias','response','urls','links']){
   if(results.length>=7)break;walk(v[k],depth+1);
  }
  if(results.length<7)for(const [k,x] of Object.entries(v).slice(0,60)){if(results.length>=7)break;if(/^\d{2,4}x(?:\d{2,4})?$/.test(k)||/^https?:/.test(k))walk(x,depth+1);}
 }
 walk(payload);return results.slice(0,7);
}
async function bounded(response,limit){
 const declared=Number(response.headers.get('content-length')||0);if(declared>limit){await response.body?.cancel();throw Error('TOO_LARGE')}
 const reader=response.body?.getReader();if(!reader)throw Error('EMPTY');let size=0,parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('TOO_LARGE')}parts.push(Buffer.from(value));}}finally{reader.releaseLock()}
 return Buffer.concat(parts,size);
}
function matchesType(b,type){
 return type==='image/jpeg'?b.length>3&&b[0]===255&&b[1]===216&&b[2]===255:type==='image/png'?b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):type==='image/webp'?b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':false;
}
export default async function handler(req,res){
 if(!guardRequest(req,res,'pinterest'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='GET'){
  const url=pinImage(req.query?.image);if(!url)return res.status(400).json({error:'Endereço de imagem inválido.'});
  if(!await featureAllowed(req,res,'pinterest'))return;
  try{
   const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'image/jpeg,image/png,image/webp'}});
   const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
   if(!r.ok||!allowedTypes.has(type)){await r.body?.cancel();return res.status(502).json({error:'Imagem indisponível ou formato não suportado.'})}
   const bytes=await bounded(r,MAX_IMAGE);if(!matchesType(bytes,type))return res.status(502).json({error:'Resposta de imagem inválida.'});
   res.setHeader('Content-Type',type);res.setHeader('Content-Length',bytes.length);return res.status(200).send(bytes);
  }catch(e){return res.status(502).json({error:e.message==='TOO_LARGE'?'Imagem acima de 4 MB. Escolha outra.':'Não foi possível carregar esta imagem.'})}
 }
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Método inválido.'})}
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Pesquisa de imagens não configurada.'});
 let q;try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;q=typeof body?.q==='string'?body.q.trim():''}catch{return res.status(400).json({error:'Pesquisa inválida.'})}
 if(q.length<2||q.length>100)return res.status(400).json({error:'Informe um termo de 2 a 100 caracteres.'});
 if(!await featureAllowed(req,res,'pinterest'))return;
 try{
  const endpoint=new URL('https://api.okarunsystem.com.br/api/pinterest');endpoint.searchParams.set('text',q);endpoint.searchParams.set('apikey',key);
  const response=await fetch(endpoint,{method:'GET',redirect:'error',signal:AbortSignal.timeout(25000),headers:{'User-Agent':'Mozilla/5.0',Accept:'image/jpeg,image/png,image/webp,application/json,application/octet-stream;q=0.8'}});
  if(!response.ok){const status=response.status,challenge=response.headers.get('cf-mitigated')==='challenge';console.warn('Okarun Pinterest upstream',{status,challenge});await response.body?.cancel();return res.status(502).json({error:status===429?'Limite de pesquisas atingido. Tente novamente depois.':status===401?'O serviço recusou a chave da pesquisa.':status===403?'O provedor da pesquisa recusou a solicitação.':'A pesquisa está indisponível no momento.',upstreamStatus:status})}
  // The documentation may display a file response as a JSON envelope even when the
  // HTTP body itself is an image. Accept both forms, with a strict byte budget.
  const declared=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  let bytes;try{bytes=await bounded(response,declared.includes('json')?MAX_JSON:MAX_IMAGE)}catch(e){return res.status(502).json({error:e.message==='TOO_LARGE'?'Imagem acima de 4 MB.':'Resposta vazia ou incompleta.'})}
  const imageType=[...allowedTypes].find(t=>matchesType(bytes,t));
  if(imageType&&(allowedTypes.has(declared)||declared==='application/octet-stream'||!declared)){
   res.setHeader('Content-Type',imageType);res.setHeader('Content-Length',bytes.length);return res.status(200).send(bytes);
  }
  let payload;try{if(bytes.length>MAX_JSON)throw Error('TOO_LARGE');payload=JSON.parse(bytes.toString('utf8'))}catch{return res.status(502).json({error:'A Okarun retornou conteúdo que não é JSON nem uma imagem compatível.'})}
  if(payload?.success===false||payload?.status===false||payload?.error)return res.status(502).json({error:'A pesquisa não pôde ser concluída.'});
  const images=extractImages(payload,key);
  if(!images.length){const wrappers=[payload,payload?.result,payload?.results,payload?.data,payload?.images];if(!wrappers.some(v=>Array.isArray(v)&&v.length===0))console.warn('Pinterest response without supported image URLs',{shape:Array.isArray(payload)?'array':typeof payload,fields:payload&&typeof payload==='object'?Object.keys(payload).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k)).slice(0,16):[]});}
  return images.length?res.status(200).json({images}):res.status(200).json({images:[]});
 }catch{return res.status(502).json({error:'Não foi possível conectar ao serviço de pesquisa.'})}
}
