// Public aliases are derived from the existing R2 key; no database or object writes.
const root='vimo-public-images/';
const ownerPattern=/^[a-f0-9]{32}$/;
const filePattern=/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif)$/;
const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'};
const MAX_BYTES=3*1024*1024;
export function uploadedUrl(key){
 const parts=typeof key==='string'?key.slice(root.length).split('/'):[];
 if(!key?.startsWith(root)||parts.length!==2||!ownerPattern.test(parts[0])||!filePattern.test(parts[1]))return null;
 return 'https://www.vimobr.space/uploaded/'+parts.join('/');
}
function sourceOrigin(value){
 let raw=String(value||'').trim().replace(/^(["'])(.*)\1$/,'$2').trim();
 if(!raw.includes('://'))raw='https://'+raw;
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||u.pathname!=='/'||!(u.hostname==='cdn.vimobr.space'||/^pub-[a-z0-9]+\.r2\.dev$/.test(u.hostname)))throw Error('Invalid R2 public origin');
 return u.origin;
}
function fail(res,status){
 res.setHeader('Cache-Control','no-store');
 return res.status(status).end();
}
export async function serveUploaded(req,res,{request=fetch,publicUrl=process.env.R2_PUBLIC_URL}={}){
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox; frame-ancestors 'none'");
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
 if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');return fail(res,405)}
 const {owner,file}=req.query||{};
 if(typeof owner!=='string'||typeof file!=='string'||!ownerPattern.test(owner)||!filePattern.test(file))return fail(res,404);
 const mime=types[file.split('.').pop()];
 try{
  // Never forward browser cookies, authorization, query strings or arbitrary origins.
  const url=sourceOrigin(publicUrl)+'/'+root+owner+'/'+file;
  const upstream=await request(url,{method:req.method,headers:{Accept:mime},redirect:'error',signal:AbortSignal.timeout(12000),cache:'no-store'});
  if(upstream.status===404)return fail(res,404);
  if(!upstream.ok)return fail(res,502);
  const type=(upstream.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  const length=upstream.headers.get('content-length');
  if(type!==mime||length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES||Number(length)===0)){await upstream.body?.cancel();return fail(res,502)}
  let bytes;
  if(req.method==='GET'){
   if(!upstream.body)return fail(res,502);
   const reader=upstream.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();return fail(res,502)}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
   if(!size)return fail(res,502);bytes=Buffer.concat(chunks,size);
  }
  res.setHeader('Content-Type',mime);
  res.setHeader('Content-Disposition','inline');
  res.setHeader('Cache-Control','public, max-age=60, s-maxage=60, must-revalidate');
  if(bytes)res.setHeader('Content-Length',String(bytes.length));else if(length!==null)res.setHeader('Content-Length',length);
  return req.method==='HEAD'?res.status(200).end():res.status(200).end(bytes);
 }catch{console.warn('vimo_uploaded_proxy_unavailable');return fail(res,502)}
}
