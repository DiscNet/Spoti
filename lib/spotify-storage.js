import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand,ListObjectsV2Command,DeleteObjectsCommand} from '@aws-sdk/client-s3';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {parseR2Config} from '../server/account/r2-storage.js';
import {guardRequest} from './request-guard.js';

const MAX_BYTES=100*1048576;
const TTL=15*60*1000;
const formats=Object.freeze({
 'audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac',
 'audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg',
 'audio/webm':'webm','audio/flac':'flac','application/zip':'zip','application/x-zip-compressed':'zip'
});
const secret=env=>String(env.VIMO_DOWNLOAD_SECRET?.trim()||env.OKARUN_API_KEY?.trim()||env.ZERO_TWO_API_KEY||'').trim();
const safeStem=value=>String(value||'vimobr-spotify').replace(/\.[a-z0-9]{1,8}$/i,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,100)||'vimobr-spotify';
const playPrefix='spotify-temp/play/';
const playLifetime=5*60*1000;
const keyPattern=/^spotify-temp\/(?:play\/\d{13}-)?[a-f0-9-]{36}\.(?:mp3|m4a|aac|wav|ogg|webm|flac|zip)$/;

function clientFor(config,makeClient){
 return makeClient({region:'auto',endpoint:'https://'+config.account+'.r2.cloudflarestorage.com',forcePathStyle:true,credentials:{accessKeyId:config.accessKeyId,secretAccessKey:config.secretAccessKey},maxAttempts:2,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
}
function encryptionKey(key){return createHash('sha256').update('vimo-spotify-download-v1:'+key).digest()}
function ticket(payload,key){
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(key),nonce);
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()]);
 return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString('base64url');
}
function verify(value,key,now){
 if(typeof value!=='string'||value.length>4000||!/^[A-Za-z0-9_-]+$/.test(value))return null;
 try{
  const bytes=Buffer.from(value,'base64url');
  if(bytes.length<29)return null;
  const decipher=createDecipheriv('aes-256-gcm',encryptionKey(key),bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  const data=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));
  if(!keyPattern.test(data.key)||!Number.isSafeInteger(data.expires)||!formats[data.type]||!/^[-a-zA-Z0-9_]{1,100}$/.test(data.stem))return null;
  return {...data,expired:data.expires<=now};
 }catch{return null}
}
const audioHosts=new Set([
 'api.okarunsystem.com.br','cdn-spotify.zm.io.vn','cdn-spotify-dncl.zm.io.vn','cdn-spotify-inter.zm.io.vn',
 'zero-two-apis.store','rapid.spotifydown.app','rapid.spotidown.app'
]);
export function spotifySourceUrl(value,env=process.env){
 if(typeof value!=='string'||value.length>12000)return null;
 try{
  const url=new URL(value);
  if(url.protocol!=='https:'||!audioHosts.has(url.hostname)||url.username||url.password||url.port||url.hash||
    [...url.searchParams.keys()].some(k=>/^(?:api[_-]?key|access_token)$/i.test(k))||
    [secret(env),env.OKARUN_API_KEY,env.ZERO_TWO_API_KEY].some(k=>k&&(value.includes(k)||value.includes(encodeURIComponent(k)))))return null;
  return url.href;
 }catch{return null}
}

// Sweep abandoned PLAY objects in creation order on subsequent requests.
async function sweepExpiredPlay(client,bucket,now){
 const signal=AbortSignal.timeout(2500);
 const page=await client.send(new ListObjectsV2Command({Bucket:bucket,Prefix:playPrefix,MaxKeys:32}),{abortSignal:signal});
 const objects=(page?.Contents||[]).filter(({Key,LastModified})=>
  typeof Key==='string' && keyPattern.test(Key) && LastModified &&
  new Date(LastModified).getTime()+playLifetime+60000<now
 ).map(({Key})=>({Key}));
 if(objects.length)await client.send(new DeleteObjectsCommand({Bucket:bucket,Delete:{Objects:objects,Quiet:true}}),{abortSignal:signal});
}

export async function storeSpotifyBytes(bytes,type,name,{env=process.env,makeClient=options=>new S3Client(options),now,play=false}={}){
 const key=secret(env),contentType=String(type||'').split(';')[0].trim().toLowerCase(),ext=formats[contentType];
 if(!key||!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_BYTES||!ext)throw Error('Spotify audio format or size rejected');
 const config=parseR2Config(env),client=clientFor(config,makeClient),lifetime=play?playLifetime:TTL;
 const prefix=play?playPrefix+String(now??Date.now()).padStart(13,'0')+'-':'spotify-temp/';
 const objectKey=prefix+randomUUID()+'.'+ext,stem=safeStem(name);
 if(play){
  try{await sweepExpiredPlay(client,config.bucket,now??Date.now())}catch{console.warn('Spotify temporary cleanup deferred')}
 }
 try{
  await client.send(new PutObjectCommand({Bucket:config.bucket,Key:objectKey,Body:bytes,ContentType:contentType,ContentDisposition:'attachment; filename="'+stem+'.'+ext+'"',CacheControl:'no-store, max-age=0',Metadata:{expires:String((now??Date.now())+lifetime)},IfNoneMatch:'*'}),{abortSignal:AbortSignal.timeout(20000)});
  return '/api/spotify?stored='+encodeURIComponent(ticket({key:objectKey,stem,type:contentType,expires:(now??Date.now())+lifetime,play},key));
 }catch(error){
  try{await client.send(new DeleteObjectCommand({Bucket:config.bucket,Key:objectKey}),{abortSignal:AbortSignal.timeout(5000)})}catch{}
  throw Object.assign(new Error('Spotify storage failed',{cause:error}),{name:'SpotifyStorageError'});
 }finally{client.destroy?.()}
}

export async function storeSpotifyDownload(rawUrl,name,options={}){
 const {env=process.env,fetcher=fetch,signal=AbortSignal.timeout(90000)}=options;
 const url=spotifySourceUrl(rawUrl,env);
 if(!secret(env)||!url)throw Error('Spotify download URL rejected');
 const response=await fetcher(url,{redirect:'error',signal,headers:{Accept:'audio/*, application/octet-stream, application/zip'}});
 return storeSpotifyResponse(response,name,options);
}

// Apply the same byte limits and MP3 checks to direct responses and CDN files.
export async function storeSpotifyResponse(response,name,options={}){
 const {play=false,track=false}=options;
 if(!response.ok||!response.body){
  await response.body?.cancel().catch(()=>{});
  throw Object.assign(Error('Spotify audio unavailable'),{upstreamStatus:response.status});
 }
 const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),ext=formats[type];
 const rawLength=response.headers.get('content-length'),encoding=response.headers.get('content-encoding'),declared=rawLength&&/^\d+$/.test(rawLength)&&(!encoding||encoding.toLowerCase()==='identity')?Number(rawLength):null;
 const binaryMp3=(play||track)&&['application/octet-stream','audio/mp3','audio/x-mp3'].includes(type);
 if((track&&ext==='zip')||(!ext&&!binaryMp3)||(play&&ext!=='mp3'&&!binaryMp3)||declared===0||declared!==null&&declared>MAX_BYTES){await response.body.cancel().catch(()=>{});throw Error('Spotify audio format or size rejected');}
 const chunks=[];let size=0;
 for await(const chunk of response.body){
  size+=chunk.byteLength;
  if(size>MAX_BYTES){await response.body.cancel().catch(()=>{});throw Error('Spotify audio exceeds 100 MiB');}
  chunks.push(Buffer.from(chunk));
 }
 if(!size||declared!==null&&size!==declared)throw Error('Incomplete Spotify audio');
 const bytes=Buffer.concat(chunks,size);
 if((play||binaryMp3||(track&&ext==='mp3')) && !(bytes.length>=4 && (bytes.subarray(0,3).toString('ascii')==='ID3' || (bytes[0]===0xff && (bytes[1]&0xe0)===0xe0 && (bytes[1]&6)!==0))))throw Error('Invalid MP3 data');
 return storeSpotifyBytes(bytes,binaryMp3?'audio/mpeg':type,name,options);
}

export async function deliverStoredSpotifyDownload(req,res,{env=process.env,makeClient=options=>new S3Client(options),now=Date.now()}={}){
 res.setHeader('Cache-Control','no-store, no-transform');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 if(!guardRequest(req,res,'media-download'))return;
 const key=secret(env),value=req.query?.stored??new URL(req.url||'/','http://localhost').searchParams.get('stored');
 const data=key&&verify(value,key,now);
 if(!data)return res.status(400).json({error:'Link de download inválido.'});
 let config;try{config=parseR2Config(env)}catch{return res.status(503).json({error:'Armazenamento de downloads da Vimo não configurado.'})}
 const client=clientFor(config,makeClient);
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
  if(!data.play)try{await client.send(new DeleteObjectCommand({Bucket:config.bucket,Key:data.key}),{abortSignal:AbortSignal.timeout(5000)})}catch{}
  client.destroy?.();
 }
}
