import {downloadTicket,requestedTicket,deliverDownload} from '../lib/media-download.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
export function instagramUrl(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||!['www.instagram.com','instagram.com','m.instagram.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('invalid host');
 const match=u.pathname.match(/^\/(?:[A-Za-z0-9._]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{3,80})\/?$/);
 if(!match)throw Error('invalid path');
 return 'https://www.instagram.com/'+(match[1]==='reels'?'reel':match[1])+'/'+match[2]+'/';
}

function mediaURL(raw,key){
 if(typeof raw!=='string'||raw.length>10000||raw.includes(key)||raw.includes(encodeURIComponent(key)))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const host=u.hostname.toLowerCase();
  // Only media delivery hosts; no arbitrary server-side media proxy.
  if(!['cdninstagram.com','fbcdn.net','instasave.website','savereels.app','api.okarunsystem.com.br'].some(d=>host===d||host.endsWith('.'+d)))return null;
  if(host==='api.okarunsystem.com.br'&&u.pathname.startsWith('/api/'))return null;
  return u.href;
 }catch{return null}
}
export function normalizeInstagram(data,key){
 if(data?.status!==true||!Array.isArray(data.midias))return null;
 const items=[];
 for(const item of data.midias.slice(0,20)){
  const kind=String(item?.tipo||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const type=/^(imagem|image|foto|photo)$/.test(kind)?'image':/^(video|mp4)$/.test(kind)?'video':null;
  if(!type)continue;
  const main=mediaURL(item.url,key),alternative=mediaURL(item.urlAlternativa,key),url=main||alternative;
  if(!url)continue;
  const raw=typeof item.nome==='string'&&!item.nome.includes(key)?item.nome:'';
  const name=raw.replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,180)||('instagram-'+(items.length+1)+(type==='video'?'.mp4':'.jpg'));
  items.push({type,url,alternative:alternative&&alternative!==url?alternative:null,thumbnail:mediaURL(item.thumbnail,key),name});
 }
 if(!items.length)return null;
 const title=items.length>1?'Carrossel do Instagram':items[0].type==='video'?'Vídeo do Instagram':'Imagem do Instagram';
 const expiry=Number(data.expiraEmSegundos);
 const video=items.find(i=>i.type==='video')?.url;
 return {title,items,total:items.length,expiresIn:Number.isFinite(expiry)&&expiry>0?Math.min(expiry,86400):null,...(video?{video}:{})};
}
export default async function handler(req,res){
 if(!await featureAllowed(req,res,'instagram'))return;
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'instagram');
 if(!guardRequest(req,res,'instagram'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Serviço Instagram não configurado.'});
 let url;
 try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;url=instagramUrl(body?.url);const source=new URL(body.url);const share=source.searchParams.get('lqvp');if(share&&/^[a-zA-Z0-9_-]{1,128}$/.test(share))url+='?lqvp='+encodeURIComponent(share);}
 catch{return res.status(400).json({error:'Informe um link válido de uma publicação ou Reel público do Instagram.'})}
 try{
  const endpoint=new URL('https://api.okarunsystem.com.br/api/dl/instagram');endpoint.searchParams.set('apikey',key);endpoint.searchParams.set('url',url);
  const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(105000),headers:{Accept:'application/json'}});
  if(!r.ok){const code=r.status;const after=r.headers.get('retry-after');if(after)res.setHeader('Retry-After',after);await r.body?.cancel();console.warn('Okarun Instagram upstream',{status:code});return res.status(code===429?429:502).json({error:code===429?'Limite de requisições atingido.':'Não foi possível preparar o conteúdo.',upstreamStatus:code})}
  const reader=r.body?.getReader();if(!reader)throw Error('EMPTY');const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('TOO_LARGE')}chunks.push(Buffer.from(value));}}finally{reader.releaseLock()}
  let data;try{data=JSON.parse(Buffer.concat(chunks,size).toString('utf8'))}catch{return res.status(502).json({error:'A Okarun não retornou JSON válido.'})}
  const result=normalizeInstagram(data,key);if(!result){console.warn('Okarun Instagram unsupported response',{fields:Object.keys(data||{}).slice(0,15).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k))});return res.status(502).json({error:'Nenhuma foto ou vídeo disponível em formato reconhecido.'})}
  return res.json({...result,items:result.items.map(item=>({...item,download:downloadTicket('instagram',item.url,item.type,item.name),alternativeDownload:downloadTicket('instagram',item.alternative,item.type,item.name)}))});
 }catch(e){console.warn('Okarun Instagram failure',{name:e?.name});return res.status(502).json({error:e.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível conectar à Okarun.'})}
}
