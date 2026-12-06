import {guardRequest} from '../lib/request-guard.js';
import {put,del} from '@vercel/blob';
import {randomUUID} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
const LIMIT=4_000_000;
const INPUT_LIMIT=3_000_000;
function publicV4(address){
  const a=address.split('.').map(Number);
  if(a.length!==4||a.some(n=>!Number.isInteger(n)||n<0||n>255))return false;
  const [x,y,z]=a;
  return !(x===0||x===10||x===127||x>=224||x===169&&y===254||x===172&&y>=16&&y<=31||x===192&&(y===168||y===0||y===2||y===88&&z===99)||x===100&&y>=64&&y<=127||x===198&&(y===18||y===19||y===51&&z===100)||x===203&&y===0&&z===113);
}
async function publicURL(raw){
  if(typeof raw!=='string'||raw.length>2000)return null;
  try{
    const u=new URL(raw);const host=u.hostname.toLowerCase().replace(/\.$/,'');
    if(u.protocol!=='https:'||u.port||u.username||u.password||!host.includes('.')||isIP(host)||/(\.local|\.localhost|\.internal|\.test|\.invalid|\.onion)$/.test(host))return null;
    const ips=await lookup(host,{all:true,family:4});
    if(!ips.length||ips.some(x=>!publicV4(x.address)))return null;
    u.hash='';return u.href;
  }catch{return null}
}
function mime(bytes){
  if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if(bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
  return null;
}
async function read(r){
  if(Number(r.headers.get('content-length')||0)>LIMIT){await r.body?.cancel();throw Error('TOO_LARGE')}
  const reader=r.body?.getReader();if(!reader)throw Error('EMPTY');const chunks=[];let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>LIMIT){await reader.cancel();throw Error('TOO_LARGE')}chunks.push(Buffer.from(value));}}finally{reader.releaseLock()}
  return Buffer.concat(chunks,n);
}
export default async function handler(req,res){
 if(!guardRequest(req,res,'removebg'))return;
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
  if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
  const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Remoção de fundo não configurada.'});
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:'Solicitação inválida.'})}
  let url=null,temporary=null;
  try{
    if(body?.file){
      if(typeof body.file!=='string'||body.file.length>4*Math.ceil(INPUT_LIMIT/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.file)||body.file.length%4!==0)return res.status(400).json({error:'Arquivo inválido ou acima de 3 MB.'});
      const bytes=Buffer.from(body.file,'base64'),type=mime(bytes);
      if(!type||bytes.length>INPUT_LIMIT||type!==body.type)return res.status(400).json({error:'Use PNG, JPG ou WebP de até 3 MB.'});
      if(!process.env.BLOB_READ_WRITE_TOKEN)return res.status(503).json({error:'O armazenamento de arquivos não está configurado.'});
      const ext=type==='image/jpeg'?'jpg':type.split('/')[1];
      const stored=await put('removebg-temp/'+randomUUID()+'.'+ext,bytes,{access:'public',contentType:type,cacheControlMaxAge:60,addRandomSuffix:true,abortSignal:AbortSignal.timeout(12000)});
      temporary=stored.url;url=temporary;
    }else{
      url=await publicURL(body?.url);if(!url)return res.status(400).json({error:'Informe um link HTTPS público de imagem.'});
      if(/(?:^|\.)(?:youtube\.com|youtu\.be)$/i.test(new URL(url).hostname))return res.status(400).json({error:'Use o link direto de uma imagem, não de um vídeo.'});
      if(url.includes(key)||url.includes(encodeURIComponent(key)))return res.status(400).json({error:'Endereço inválido.'});
    }
    const endpoint=new URL('https://api.okarunsystem.com.br/api/ia/removebg');
    endpoint.searchParams.set('apikey',key);endpoint.searchParams.set('url',url);
    const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(90000),headers:{Accept:'image/png,application/octet-stream;q=0.8'}});
    if(!r.ok){const code=r.status;await r.body?.cancel();console.warn('Okarun removebg upstream',{status:code});return res.status(code===429?429:502).json({error:code===429?'Limite de processamento atingido.': 'O serviço não conseguiu remover o fundo.',upstreamStatus:code})}
    const bytes=await read(r),type=mime(bytes),declared=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(type!=='image/png'||(declared&&declared!=='image/png'&&declared!=='application/octet-stream')||bytes.length<33||bytes.toString('ascii',12,16)!=='IHDR')return res.status(502).json({error:'O serviço não retornou um PNG válido.'});
    const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
    if(!w||!h||w*h>32000000)return res.status(502).json({error:'O resultado ultrapassou 32 megapixels.'});
    res.setHeader('Content-Type','image/png');res.setHeader('Content-Length',bytes.length);return res.status(200).send(bytes);
  }catch(e){console.warn('Okarun removebg failure',{name:e?.name});return res.status(502).json({error:e.message==='TOO_LARGE'?'O PNG ultrapassou 4 MB, limite do servidor.':e.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível processar a imagem.'})}
  finally{if(temporary)try{await del(temporary,{abortSignal:AbortSignal.timeout(7000)})}catch(e){console.warn('Removebg temporary file cleanup failed',{name:e?.name})}}
}
