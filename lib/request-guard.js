// Shared inexpensive API abuse guard. In-memory limits are per function instance,
// not a global quota; configure a distributed edge rate limit for production.
const windows=new Map();
const WINDOW=60000,MAX_KEYS=4096;
const caps={brat:30,'brat-gif':5,welcome:10,chat:12,imagine:5,instagram:12,'media-search':15,nick:10,pinterest:24,removebg:5,spotify:12,'spotify-docs':12,'download-docs':12,shazam:5,tiktok:12,upscale:5,youtube:12};
export function guardRequest(req,res,route,now=Date.now()){
 const headers=req.headers||{},method=req.method;
 if(method!=='POST'&&!(['pinterest','brat','brat-gif','welcome','spotify-docs','download-docs','media-download'].includes(route)&&method==='GET'))return true; // let the handler send its own 405
 const fail=(status,error)=>{res.setHeader('Cache-Control','no-store');res.status(status).json({error,retryable:false});return false};
 const publicRead=['brat','brat-gif','welcome','spotify-docs','download-docs'].includes(route)&&method==='GET';
 if(!publicRead&&headers['sec-fetch-site']==='cross-site')return fail(403,'Origem não permitida.');
 const origin=headers.origin;
 if(origin&&!publicRead){
  let parsed;try{parsed=new URL(origin)}catch{return fail(403,'Origem não permitida.')}
  const host=String(headers.host||'').toLowerCase();
  if(parsed.host.toLowerCase()!==host||!['https:','http:'].includes(parsed.protocol))return fail(403,'Origem não permitida.');
  if(process.env.VERCEL&&parsed.protocol!=='https:')return fail(403,'Use HTTPS.');
 }
 if(method==='POST'){
  const type=String(headers['content-type']||'').split(';')[0].trim().toLowerCase();
  if(type!=='application/json')return fail(415,'Envie uma solicitação JSON válida.');
  const len=Number(headers['content-length']||0);
  if(!Number.isFinite(len)||len<0||len>4*1024*1024)return fail(413,'Solicitação muito grande.');
 }
 // Vercel normalizes x-vercel-forwarded-for; do not trust arbitrary client headers elsewhere.
 const address=process.env.VERCEL?String(headers['x-vercel-forwarded-for']||headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim():String(req.socket?.remoteAddress||'local');
 const key=route+':'+address.slice(0,100);
 let entry=windows.get(key);
 if(!entry||entry.until<=now){
  if(windows.size>=MAX_KEYS){for(const [k,v] of windows)if(v.until<=now)windows.delete(k);}
  if(windows.size>=MAX_KEYS&&!windows.has(key)){res.setHeader('Retry-After','60');return fail(429,'Muitas solicitações. Aguarde um minuto.')}
  entry={count:0,until:now+WINDOW};windows.set(key,entry);
 }
 const limit=caps[route]||12;
 if(entry.count>=limit){res.setHeader('Retry-After',String(Math.max(1,Math.ceil((entry.until-now)/1000))));return fail(429,'Muitas solicitações. Aguarde antes de tentar novamente.')}
 entry.count++;return true;
}
