import {downloadTicket,requestedTicket,deliverDownload} from '../lib/media-download.js';
import {guardRequest} from '../lib/request-guard.js';
import {withTemporaryR2Image} from '../server/account/r2-temporary.js';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
const LIMIT=4_000_000;
const TYPES=['image/png','image/jpeg','image/webp'];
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
function candidates(data){
  const results=[];let count=0;
  function walk(v,depth=0){
    if(depth>5||++count>80||!v)return;
    if(typeof v==='string'){if(v.startsWith('https://'))results.push(v);else if(v.startsWith('/temp/'))results.push('https://api.okarunsystem.com.br'+v);return}
    if(Array.isArray(v)){for(const x of v.slice(0,10))walk(x,depth+1);return}
    if(typeof v==='object')for(const k of ['unblur','enhanced','imagem','url_imagem','outputUrl','url','image','image_url','imageUrl','output','output_url','download','download_url','result','resultado','data','images'])if(Object.hasOwn(v,k))walk(v[k],depth+1);
  }
  walk(data);return [...new Set(results)].slice(0,8)
}
export default async function handler(req,res){
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'upscale');
 if(!guardRequest(req,res,'upscale'))return;
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
  if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
  const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Upscale não configurado.'});
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:'Solicitação inválida.'})}
  const scale=body?.scale;if(scale!==2&&scale!==4)return res.status(400).json({error:'Escolha a escala 2× ou 4×.'});
  let url=null,local=null;
  try{
    if(body?.file){
      if(typeof body.file!=='string'||body.file.length>4*Math.ceil(INPUT_LIMIT/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.file)||body.file.length%4!==0)return res.status(400).json({error:'Arquivo inválido ou acima de 3 MB.'});
      const bytes=Buffer.from(body.file,'base64'),type=mime(bytes);
      if(!type||bytes.length>INPUT_LIMIT||type!==body.type)return res.status(400).json({error:'Use uma imagem PNG, JPG ou WebP de até 3 MB.'});
      local={bytes,type};
    }else{
      url=await publicURL(body?.url);if(!url)return res.status(400).json({error:'Informe um link HTTPS público de imagem.'});
      if(url.includes(key)||url.includes(encodeURIComponent(key)))return res.status(400).json({error:'Endereço inválido.'});
    }
    const processImage=async url=>{
    const endpoint=new URL('https://api.okarunsystem.com.br/api/ia/unblur');
    endpoint.searchParams.set('apikey',key);endpoint.searchParams.set('url',url);endpoint.searchParams.set('scale',String(scale));
    const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(90000),headers:{Accept:'image/png,image/jpeg,image/webp,application/json,application/octet-stream;q=0.8'}});
    if(!r.ok){const code=r.status;await r.body?.cancel();console.warn('Okarun upscale upstream',{status:code});return {status:code===429?429:502,json:{error:code===429?'Limite de processamento atingido.': 'O serviço não conseguiu ampliar esta imagem.',upstreamStatus:code}}}
    const bytes=await read(r);const type=mime(bytes);const declared=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(type)return {status:200,type,bytes};
    let json;const rawText=bytes.toString('utf8').trim();try{json=rawText.startsWith('https://')?rawText:JSON.parse(rawText)}catch{return {status:502,json:{error:'O serviço retornou um formato de imagem não reconhecido.'}}}
    if(json?.status===false||json?.success===false||json?.error)return {status:502,json:{error:'Não foi possível concluir o upscale.'}};
    for(const raw of candidates(json)){
      if(raw===url||raw.includes(key)||raw.includes(encodeURIComponent(key)))continue;
      const output=await publicURL(raw);if(output&&output!==url)return {status:200,json:{url:output}};
    }
    console.warn('Okarun upscale response without recognized image',{fields:Object.keys(json||{}).slice(0,15).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k))});
    return {status:502,json:{error:'A resposta não contém uma imagem ampliada reconhecida.'}};
    };
    // Finish cleanup before committing either a binary or JSON response.
    const result=local?await withTemporaryR2Image(local.bytes,local.type,processImage,{purpose:'upscale'}):await processImage(url);
    if(result.bytes){res.setHeader('Content-Type',result.type);res.setHeader('Content-Length',result.bytes.length);return res.status(result.status).send(result.bytes)}
    const json=result.status===200&&result.json?.url?{...result.json,download:downloadTicket('upscale',result.json.url,'image','vimobr-upscale')}:result.json;
    return res.status(result.status).json(json);
  }catch(e){console.warn('Okarun upscale failure',{name:e?.name});return res.status(e.name==='R2ConfigurationError'?503:502).json({error:e.name==='R2ConfigurationError'?'Armazenamento R2 não configurado.':e.message==='TOO_LARGE'?'A imagem ultrapassou 4 MB, limite do servidor.':e.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível conectar ao serviço de upscale.'})}
}
