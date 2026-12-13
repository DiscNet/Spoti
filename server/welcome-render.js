import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const WELCOME_SIZE=1024,WELCOME_MAX_BYTES=3*1024*1024;
const DEFAULT_TEXT='Seja bem vindo!',DEFAULT_COLOR='#ff2525',FONT='Vimo Welcome';
const uploadPath=/^\/uploaded\/[a-f0-9]{32}\/[a-f0-9-]{36}\.(?:jpe?g|png|webp)$/;
const r2Path=/^\/vimo-public-images\/[a-f0-9]{32}\/[a-f0-9-]{36}\.(?:jpe?g|png|webp)$/;
const discordPath=/^\/(?:avatars\/\d+\/[a-f0-9]+|embed\/avatars\/\d+|attachments\/\d+\/\d+\/[a-zA-Z0-9_.%-]+)\.(?:jpe?g|png|webp)$/;
function sourceError(){return Object.assign(Error('Imagem indisponível ou inválida.'),{name:'WelcomeImageError'})}
export function welcomeImageUrl(value,env=process.env){
 if(typeof value!=='string'||value.length>1800)throw Error('Informe uma URL HTTPS de imagem.');
 let url;try{url=new URL(value.trim())}catch{throw Error('Informe uma URL HTTPS de imagem.')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash)throw Error('URL de imagem inválida.');
 const host=url.hostname,own=host==='www.vimobr.space'||host==='vimobr.space';
 if(own&&uploadPath.test(url.pathname)&&!url.search){url.hostname='www.vimobr.space';return url.href}
 let r2Host='cdn.vimobr.space';
 try{const raw=String(env.R2_PUBLIC_URL||'').trim().replace(/^(['"])(.*)\1$/,'$2');const r=new URL(raw.includes('://')?raw:'https://'+raw);if(r.protocol==='https:'&&!r.username&&!r.password&&!r.port&&/^pub-[a-z0-9]+\.r2\.dev$/.test(r.hostname))r2Host=r.hostname}catch{}
 if((host==='cdn.vimobr.space'||host===r2Host)&&r2Path.test(url.pathname)&&!url.search)return url.href;
 if((host==='cdn.discordapp.com'||host==='media.discordapp.net')&&discordPath.test(url.pathname))return url.href;
 throw Error('Use um link de imagem do VimoBr (/upload) ou do CDN do Discord.');
}
export function parseWelcomeQuery(query={},env=process.env){
 const image=welcomeImageUrl(query.image,env);
 if(query.text!==undefined&&(typeof query.text!=='string'||query.text.length>240))throw Error('Informe um texto de até 60 caracteres.');
 const text=(query.text??DEFAULT_TEXT).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/gu,' ').trim()||DEFAULT_TEXT;
 if(Array.from(text).length>60)throw Error('Informe um texto de até 60 caracteres.');
 const color=query.color??DEFAULT_COLOR;
 if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))throw Error('Use uma cor hexadecimal no formato #RRGGBB.');
 return {image,text,color:color.toLowerCase()};
}
// Inspect only supported raster headers before native decoding; bound dimensions and reject animation.
export function rasterDimensions(b,type){
 if(type==='image/png'&&b.length>=33&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.readUInt32BE(8)===13&&b.toString('ascii',12,16)==='IHDR'){
  for(let p=8;p+12<=b.length;){const n=b.readUInt32BE(p);if(n>b.length-p-12)throw sourceError();const tag=b.toString('ascii',p+4,p+8);if(tag==='acTL')throw sourceError();if(tag==='IEND')return [b.readUInt32BE(16),b.readUInt32BE(20)];p+=n+12}
 }
 if(type==='image/jpeg'&&b.length>4&&b[0]===255&&b[1]===216){
  for(let p=2;p+4<=b.length;){if(b[p++]!==255)break;while(p<b.length&&b[p]===255)p++;const m=b[p++];if(m===218||m===217||p+2>b.length)break;const n=b.readUInt16BE(p);if(n<2||p+n>b.length)break;if([192,193,194].includes(m)&&n>=8)return [b.readUInt16BE(p+5),b.readUInt16BE(p+3)];p+=n}
 }
 if(type==='image/webp'&&b.length>=30&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'){
  const tag=b.toString('ascii',12,16);
  if(tag==='VP8X'&&!(b[20]&2))return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)];
  if(tag==='VP8 '&&b[23]===157&&b[24]===1&&b[25]===42)return [b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383];
  if(tag==='VP8L'&&b[20]===47){const n=b.readUInt32LE(21);return [(n&16383)+1,((n>>>14)&16383)+1]}
 }
 throw sourceError();
}
export async function readWelcomeImage(value,{request=fetch,env=process.env}={}){
 const url=welcomeImageUrl(value,env);
 try{
  const response=await request(url,{method:'GET',redirect:'error',headers:{Accept:'image/png,image/jpeg,image/webp'},cache:'no-store',signal:AbortSignal.timeout(9000)});
  const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),length=response.headers.get('content-length');
  if(!response.ok||!['image/png','image/jpeg','image/webp'].includes(type)||!response.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>WELCOME_MAX_BYTES))){await response.body?.cancel();throw sourceError()}
  const reader=response.body.getReader(),chunks=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>WELCOME_MAX_BYTES){await reader.cancel();throw sourceError()}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
  const bytes=Buffer.concat(chunks,total),[w,h]=rasterDimensions(bytes,type);
  if(!w||!h||w>4096||h>4096||w*h>8000000)throw sourceError();
  return await loadImage(bytes);
 }catch{throw sourceError()}
}
let fontReady=false;
function prepareFont(){if(!fontReady){if(!GlobalFonts.registerFromPath(require.resolve('@expo-google-fonts/roboto/700Bold/Roboto_700Bold.ttf'),FONT))throw Error('Welcome font unavailable');fontReady=true}}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const rgba=(color,a)=>'rgba('+rgb(color).join(',')+','+a+')';
function rounded(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function cover(ctx,img,x,y,w,h){const s=Math.max(w/img.width,h/img.height);ctx.drawImage(img,x+(w-img.width*s)/2,y+(h-img.height*s)/2,img.width*s,img.height*s)}
function strokeGlow(ctx,color,width=4,blur=24){ctx.save();ctx.shadowColor=rgba(color,1);ctx.shadowBlur=blur;ctx.lineWidth=width+2;ctx.strokeStyle=rgba(color,.85);ctx.stroke();ctx.restore();ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
function circle(ctx,x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.closePath()}
export async function renderWelcome(options,{loadSource=readWelcomeImage}={}){
 const img=await loadSource(options.image);prepareFont();
 const {text,color}=options,size=WELCOME_SIZE,canvas=createCanvas(size,size),g=canvas.getContext('2d');
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 const x=22,y=22,w=980,h=980,r=70,cx=512,cy=445,avatarR=151;
 g.save();rounded(g,x,y,w,h,r);g.clip();
 cover(g,img,x,y,w,h);g.fillStyle='rgba(0,0,0,.56)';g.fillRect(x,y,w,h);
 const wash=g.createLinearGradient(0,0,size,size);wash.addColorStop(0,rgba(color,.12));wash.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=wash;g.fillRect(x,y,w,h);
 // Continuous curved glass reflection sweeping across the upper-left corner.
 g.save();g.beginPath();g.moveTo(x,y);g.lineTo(720,y);g.bezierCurveTo(664,76,530,139,380,197);g.bezierCurveTo(235,253,112,257,x,365);g.closePath();
 const reflection=g.createLinearGradient(80,22,370,325);reflection.addColorStop(0,'rgba(255,255,255,.34)');reflection.addColorStop(.42,'rgba(255,255,255,.12)');reflection.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=reflection;g.fill();g.restore();
 const edge=g.createRadialGradient(96,82,5,96,82,400);edge.addColorStop(0,'rgba(255,255,255,.17)');edge.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=edge;g.fillRect(x,y,w,h);
 const halo=g.createRadialGradient(cx,cy,avatarR*.78,cx,cy,avatarR+85);halo.addColorStop(0,rgba(color,.48));halo.addColorStop(.38,rgba(color,.28));halo.addColorStop(1,rgba(color,0));g.fillStyle=halo;g.fillRect(cx-260,cy-260,520,520);
 g.save();circle(g,cx,cy,avatarR);g.clip();g.fillStyle='#111';g.fillRect(cx-avatarR,cy-avatarR,avatarR*2,avatarR*2);cover(g,img,cx-avatarR,cy-avatarR,avatarR*2,avatarR*2);g.restore();
 circle(g,cx,cy,avatarR+5);strokeGlow(g,color,5,36);
 circle(g,cx,cy,avatarR+12);g.lineWidth=1.5;g.strokeStyle=rgba(color,.56);g.stroke();
 let fs=76;for(;fs>22;fs-=2){g.font=fs+'px "'+FONT+'"';if(g.measureText(text).width<=800)break}
 g.font=fs+'px "'+FONT+'"';const tw=Math.min(800,g.measureText(text).width),bw=Math.min(886,Math.max(300,tw+76)),bh=Math.max(100,fs+50),bx=cx-bw/2,by=650;
 rounded(g,bx,by,bw,bh,32);
 g.save();g.shadowColor=rgba(color,.75);g.shadowBlur=32;g.fillStyle='rgba(9,5,12,.76)';g.fill();g.restore();
 const glass=g.createLinearGradient(bx,by,bx,by+bh);glass.addColorStop(0,'rgba(255,255,255,.19)');glass.addColorStop(.45,rgba(color,.15));glass.addColorStop(1,'rgba(0,0,0,.22)');g.fillStyle=glass;g.fill();
 g.lineWidth=2.5;g.strokeStyle=rgba(color,.82);g.stroke();
 g.save();g.font=fs+'px "'+FONT+'"';g.textAlign='center';g.textBaseline='middle';g.shadowColor=rgba(color,1);g.shadowBlur=22;g.fillStyle=color;g.fillText(text,cx,by+bh/2,800);g.shadowBlur=0;g.lineWidth=.65;g.strokeStyle='rgba(255,255,255,.46)';g.strokeText(text,cx,by+bh/2,800);g.restore();
 g.restore();
 rounded(g,x,y,w,h,r);strokeGlow(g,color,5,34);
 rounded(g,x+6,y+6,w-12,h-12,r-6);g.strokeStyle='rgba(255,255,255,.28)';g.lineWidth=1;g.stroke();
 const bytes=await canvas.encode('png');if(bytes.length>4*1024*1024)throw Object.assign(Error('PNG too large'),{name:'WelcomeTooLarge'});return bytes;
}
