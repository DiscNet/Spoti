import {createHmac,timingSafeEqual} from 'node:crypto';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {guardRequest} from './request-guard.js';

const OKARUN='api.okarunsystem.com.br';
const ZERO_TWO='zero-two-apis.store';
const providers={instagram:[OKARUN,ZERO_TWO,'cdninstagram.com','fbcdn.net','instasave.website','savereels.app'],tiktok:[OKARUN,'tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','tiktokv.com','tikwm.com','tiktokcdn-in.com','muscdn.com','ibytedtos.com'],youtube:[OKARUN,'googlevideo.com'],spotify:[OKARUN],upscale:[OKARUN],download:[OKARUN,'tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','tiktokv.com','tikwm.com','tiktokcdn-in.com','muscdn.com','ibytedtos.com','googlevideo.com','cdninstagram.com','fbcdn.net','video.twimg.com','sndcdn.com','pinimg.com']};
const formats={
 image:{'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/heic':'heic','image/heif':'heif','image/gif':'gif'},
 video:{'video/mp4':'mp4','video/webm':'webm'},
 audio:{'audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac'},
 archive:{'application/zip':'zip','application/x-zip-compressed':'zip'}
};
const limits={image:20*1048576,video:100*1048576,audio:100*1048576,archive:100*1048576};
const secret=()=>process.env.VIMO_DOWNLOAD_SECRET?.trim()||process.env.OKARUN_API_KEY?.trim();
function allowed(raw,provider){
 if(typeof raw!=='string'||raw.length>12000||!Object.hasOwn(providers,provider))return null;
 try{
  const u=new URL(raw),h=u.hostname;
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname==='/'||u.pathname.startsWith('/api/')||u.pathname.startsWith('/api%')||!providers[provider].some(d=>h===d||(d!==OKARUN&&h.endsWith('.'+d))))return null;
  if([...u.searchParams.keys()].some(k=>/^(?:api[_-]?key|access_token)$/i.test(k)))return null;
  return u.href;
 }catch{return null}
}
function sign(payload,key){return createHmac('sha256',key).update('vimo-download-v1:'+payload).digest('base64url')}
export function downloadTicket(provider,raw,kind,name,{key=secret(),now=Date.now(),ttl=15*60*1000}={}){
 const url=allowed(raw,provider);
 if(!key||!url||url.includes(key)||url.includes(encodeURIComponent(key))||!Object.hasOwn(formats,kind))return null;
 const stem=String(name||'vimobr-'+provider).replace(/\.[a-z0-9]{1,8}$/i,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,100)||'vimobr';
 const payload=Buffer.from(JSON.stringify({provider,url,kind,stem,expires:now+Math.min(15*60*1000,Math.max(1000,ttl))})).toString('base64url');
 const route=provider==='upscale'?'/api/ai?action=upscale&':'/api/'+provider+'?';
 return route+'ticket='+payload+'.'+sign(payload,key);
}
export function verifyTicket(token,provider,{key=secret(),now=Date.now()}={}){
 if(!key||typeof token!=='string'||token.length>20000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))return null;
 try{
  const [payload,mac]=token.split('.');
  if(!timingSafeEqual(Buffer.from(mac),Buffer.from(sign(payload,key))))return null;
  const p=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(p.provider!==provider||!allowed(p.url,provider)||!Object.hasOwn(formats,p.kind)||!Number.isSafeInteger(p.expires)||p.expires<=now||p.expires>now+15*60*1000||!(/^[a-zA-Z0-9_-]{1,100}$/).test(p.stem))return null;
  return p;
 }catch{return null}
}
export function requestedTicket(req){
 if(req.method!=='GET')return null;
 const ticket=req.query?.ticket??new URL(req.url||'/','http://localhost').searchParams.get('ticket');
 return typeof ticket==='string'?ticket:null;
}
export async function deliverDownload(req,res,provider,fetcher=fetch){
 res.setHeader('Cache-Control','no-store, no-transform');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 if(!guardRequest(req,res,'media-download'))return;
 const fail=(status,error)=>res.status(status).json({error});
 const p=verifyTicket(requestedTicket(req),provider);
 if(!p)return fail(400,'Link de download inválido ou expirado. Prepare o arquivo novamente.');
 try{
  // No browser credentials, cookies, origin spoofing, or arbitrary URL redirects.
  const upstream=await fetcher(p.url,{redirect:'error',signal:AbortSignal.timeout(90000),headers:{Accept:Object.keys(formats[p.kind]).join(', ')}});
  if(!upstream.ok){
   await upstream.body?.cancel().catch(()=>{});
   return fail([401,403,404,410].includes(upstream.status)?upstream.status:upstream.status===429?429:502,'O fornecedor não disponibilizou este arquivo. Prepare novamente.');
  }
  const type=(upstream.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),ext=formats[p.kind][type];
  const limit=limits[p.kind],rawLength=upstream.headers.get('content-length'),declared=rawLength&&/^\d+$/.test(rawLength)?Number(rawLength):null;
  if(!ext||!upstream.body||declared===0||declared>limit){
   await upstream.body?.cancel().catch(()=>{});
   return fail(declared>limit?413:502,declared>limit?'Arquivo acima do limite de download.':'O fornecedor não retornou um arquivo válido.');
  }
  const encoded=upstream.headers.get('content-encoding'),expected=!encoded||encoded.toLowerCase()==='identity'?declared:null;
  let count=0;
  const limiter=new Transform({transform(chunk,enc,cb){count+=chunk.length;if(count>limit||expected!==null&&count>expected)return cb(Error('download size'));cb(null,chunk)},flush(cb){cb(!count||expected!==null&&count!==expected?Error('incomplete download'):null)}});
  res.status(200);res.setHeader('Content-Type',type);res.setHeader('Content-Disposition','attachment; filename="'+p.stem+'.'+ext+'"');
  if(expected!==null)res.setHeader('Content-Length',String(expected));
  await pipeline(Readable.fromWeb(upstream.body),limiter,res);
 }catch(e){
  if(res.headersSent||res.destroyed){if(!res.destroyed)res.destroy();return}
  return fail(502,'Não foi possível receber o arquivo do fornecedor. Tente preparar novamente.');
 }
}
