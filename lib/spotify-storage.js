import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
import {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {parseR2Config} from '../server/account/r2-storage.js';
import {guardRequest} from './request-guard.js';

const MAX_BYTES=100*1048576;
const TTL=15*60*1000;
const formats=Object.freeze({
 'audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac',
 'audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg',
 'audio/webm':'webm','audio/flac':'flac','application/zip':'zip'
});
const secret=env=>String(env.VIMO_DOWNLOAD_SECRET||env.OKARUN_API_KEY||'').trim();
const safeStem=value=>String(value||'vimobr-spotify').replace(/\.[a-z0-9]{1,8}$/i,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,100)||'vimobr-spotify';
const keyPattern=/^spotify-temp\/[a-f0-9-]{36}\.(?:mp3|m4a|aac|wav|ogg|webm|flac|zip)$/;

function clientFor(config,makeClient){
 return makeClient({region:'auto',endpoint:'https://'+config.account+'.r2.cloudflarestorage.com',forcePathStyle:true,credentials:{accessKeyId:config.accessKeyId,secretAccessKey:config.secretAccessKey},maxAttempts:2,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
}
function sign(payload,key){return createHmac('sha256',key).update('vimo-spotify-download-v1:'+payload).digest('base64url')}
function ticket(payload,key){const encoded=Buffer.from(JSON.stringify(payload)).toString('base64url');return encoded+'.'+sign(encoded,key)}
function verify(value,key,now){
 if(typeof value!=='string'||value.length>4000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(value))return null;
 try{
  const [encoded,mac]=value.split('.');
  if(!timingSafeEqual(Buffer.from(mac),Buffer.from(sign(encoded,key))))return null;
  const data=JSON.parse(Buffer.from(encoded,'base64url').toString('utf8'));
  if(!keyPattern.test(data.key)||!Number.isSafeInteger(data.expires)||!formats[data.type]||!/^[-a-zA-Z0-9_]{1,100}$/.test(data.stem))return null;
  return {...data,expired:data.expires<=now};
 }catch{return null}
}
function sourceUrl(value,env){
 if(typeof value!=='string'||value.length>12000)return null;
 try{
  const url=new URL(value);
  if(url.protocol!=='https:'||url.hostname!=='api.okarunsystem.com.br'||url.username||url.password||url.port||url.hash||
    [...url.searchParams.keys()].some(k=>/^(?:api[_-]?key|access_token)$/i.test(k))||
    value.includes(secret(env)))return null;
  return url.href;
 }catch{return null}
}

export async function storeSpotifyBytes(bytes,type,name,{env=process.env,makeClient=options=>new S3Client(options),now=Date.now()}={}){
 const key=secret(env),contentType=String(type||'').split(';')[0].trim().toLowerCase(),ext=formats[contentType];
 if(!key||!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_BYTES||!ext)throw Error('Spotify audio format or size rejected');
 const config=parseR2Config(env),client=clientFor(config,makeClient),expires=now+TTL;
 const objectKey='spotify-temp/'+randomUUID()+'.'+ext,stem=safeStem(name);
 try{
  await client.send(new PutObjectCommand({Bucket:config.bucket,Key:objectKey,Body:bytes,ContentType:contentType,ContentDisposition:'attachment; filename="'+stem+'.'+ext+'"',CacheControl:'no-store, max-age=0',Metadata:{expires:String(expires)},IfNoneMatch:'*'}),{abortSignal:AbortSignal.timeout(20000)});
  return '/api/spotify?stored='+encodeURIComponent(ticket({key:objectKey,stem,type:contentType,expires},key));
 }catch(error){
  try{await client.send(new DeleteObjectCommand({Bucket:config.bucket,Key:objectKey}),{abortSignal:AbortSignal.timeout(5000)})}catch{}
  throw error;
 }finally{client.destroy?.()}
}

export async function storeSpotifyDownload(rawUrl,name,{env=process.env,fetcher=fetch,makeClient=options=>new S3Client(options),now=Date.now()}={}){
 const url=sourceUrl(rawUrl,env);
 if(!secret(env)||!url)throw Error('Spotify download URL rejected');
 const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(90000),headers:{Accept:'audio/*, application/zip'}});
 if(!response.ok||!response.body){await response.body?.cancel().catch(()=>{});throw Error('Spotify audio unavailable');}
 const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),ext=formats[type];
 const rawLength=response.headers.get('content-length'),declared=rawLength&&/^\d+$/.test(rawLength)?Number(rawLength):null;
 if(!ext||declared===0||declared!==null&&declared>MAX_BYTES){await response.body.cancel().catch(()=>{});throw Error('Spotify audio format or size rejected');}
 const chunks=[];let size=0;
 for await(const chunk of response.body){
  size+=chunk.byteLength;
  if(size>MAX_BYTES){await response.body.cancel().catch(()=>{});throw Error('Spotify audio exceeds 100 MiB');}
  chunks.push(Buffer.from(chunk));
 }
 if(!size||declared!==null&&size!==declared)throw Error('Incomplete Spotify audio');
 return storeSpotifyBytes(Buffer.concat(chunks,size),type,name,{env,makeClient,now});
}

export async function deliverStoredSpotifyDownload(req,res,{env=process.env,makeClient=options=>new S3Client(options),now=Date.now()}={}){
 res.setHeader('Cache-Control','no-store, no-transform');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 if(!guardRequest(req,res,'media-download'))return;
 const key=secret(env),value=req.query?.stored??new URL(req.url||'/','http://localhost').searchParams.get('stored');
 const data=key&&verify(value,key,now);
 if(!data)return res.status(400).json({error:'Link de download inválido.'});
 const config=parseR2Config(env),client=clientFor(config,makeClient);
 if(data.expired){
  try{await client.send(new DeleteObjectCommand({Bucket:config.bucket,Key:data.key}),{abortSignal:AbortSignal.timeout(5000)})}catch{}
  client.destroy?.();
  return res.status(410).json({error:'Link expirado. Prepare o arquivo novamente.'});
 }
 let output;
 try{
  output=await client.send(new GetObjectCommand({Bucket:config.bucket,Key:data.key}),{abortSignal:AbortSignal.timeout(15000)});
  const ext=formats[data.type],size=Number(output.ContentLength);
  if(!output.Body||!Number.isSafeInteger(size)||size<1||size>MAX_BYTES)throw Error('Invalid stored Spotify audio');
  let count=0;
  const limiter=new Transform({transform(chunk,encoding,callback){count+=chunk.length;callback(count>MAX_BYTES?Error('Spotify download too large'):null,chunk)},flush(callback){callback(!count||count!==size?Error('Incomplete Spotify download'):null)}});
  res.status(200);
  res.setHeader('Content-Type',data.type);
  res.setHeader('Content-Length',String(size));
  res.setHeader('Content-Disposition','attachment; filename="'+data.stem+'.'+ext+'"');
  await pipeline(output.Body,limiter,res);
 }catch(error){
  if(res.headersSent||res.destroyed){if(!res.destroyed)res.destroy()}
  else res.status(502).json({error:'Não foi possível disponibilizar o arquivo armazenado.'});
 }finally{
  try{await client.send(new DeleteObjectCommand({Bucket:config.bucket,Key:data.key}),{abortSignal:AbortSignal.timeout(5000)})}catch{}
  client.destroy?.();
 }
}
