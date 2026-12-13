import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const WELCOME_SIZE=1024,WELCOME_MAX_BYTES=3*1024*1024;
const DEFAULT_TEXT='Seja bem vindo!',DEFAULT_SUBTEXT='Siga as regras e aproveite bem!',DEFAULT_COLOR='#ff2525',FONT='Vimo Welcome',SUBFONT='Vimo Welcome Regular';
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
 if(query.subtext!==undefined&&(typeof query.subtext!=='string'||query.subtext.length>360))throw Error('Informe um subtexto de até 90 caracteres.');
 const subtext=(query.subtext??DEFAULT_SUBTEXT).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/gu,' ').trim();
 if(Array.from(subtext).length>90)throw Error('Informe um subtexto de até 90 caracteres.');
 const color=query.color??DEFAULT_COLOR;
 if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))throw Error('Use uma cor hexadecimal no formato #RRGGBB.');
 return {image,text,subtext,color:color.toLowerCase()};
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
function prepareFont(){if(!fontReady){if(!GlobalFonts.registerFromPath(require.resolve('@expo-google-fonts/roboto/700Bold/Roboto_700Bold.ttf'),FONT))throw Error('Welcome font unavailable');if(!GlobalFonts.registerFromPath(require.resolve('@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf'),SUBFONT))throw Error('Welcome subtext font unavailable');fontReady=true}}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const rgba=(color,a)=>'rgba('+rgb(color).join(',')+','+a+')';
function rounded(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function cover(ctx,img,x,y,w,h){const s=Math.max(w/img.width,h/img.height);ctx.drawImage(img,x+(w-img.width*s)/2,y+(h-img.height*s)/2,img.width*s,img.height*s)}
function strokeGlow(ctx,color,width=4,blur=24){ctx.save();ctx.shadowColor=rgba(color,1);ctx.shadowBlur=blur;ctx.lineWidth=width+2;ctx.strokeStyle=rgba(color,.85);ctx.stroke();ctx.restore();ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
function circle(ctx,x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.closePath()}
// Measure visible ink rather than relying on a middle baseline or stretched glyphs.
const segmenter=new Intl.Segmenter('pt-BR',{granularity:'grapheme'});
function inkMetrics(ctx,text,fs){
 const m=ctx.measureText(text);
 const left=Number.isFinite(m.actualBoundingBoxLeft)?m.actualBoundingBoxLeft:0;
 const right=Number.isFinite(m.actualBoundingBoxRight)?m.actualBoundingBoxRight:m.width;
 return {text,left,right,width:Math.max(m.width,left+right),ascent:Math.max(0,m.actualBoundingBoxAscent||fs*.78),descent:Math.max(0,m.actualBoundingBoxDescent||fs*.12)};
}
export function layoutWelcomeText(ctx,text,maxWidth=790,{family=FONT,start=76,min=18,wrapAt=56,maxHeight=164}={}){
 prepareFont();ctx.save();ctx.textAlign='left';ctx.textBaseline='alphabetic';
 try{
  for(let fs=start;fs>=min;fs-=2){
   ctx.font=fs+'px "'+family+'"';
   const fits=s=>inkMetrics(ctx,s,fs).width<=maxWidth;
   let lines=[text];
   if(!fits(text)){
    if(fs>wrapAt)continue;
    lines=[];let line='';
    for(const word of text.split(' ')){
     const joined=line?line+' '+word:word;
     if(fits(joined)){line=joined;continue}
     if(line){lines.push(line);line=''}
     if(fits(word)){line=word;continue}
     for(const {segment} of segmenter.segment(word)){
      if(line&&!fits(line+segment)){lines.push(line);line=''}
      line+=segment;
     }
    }
    if(line)lines.push(line);
   }
   if(lines.length>2||lines.some(s=>!fits(s)))continue;
   const rows=lines.map(s=>inkMetrics(ctx,s,fs)),gap=Math.round(fs*.18);
   const height=rows.reduce((n,row)=>n+row.ascent+row.descent,0)+gap*(rows.length-1);
   if(height>maxHeight)continue;
   return {fontSize:fs,rows,height,gap,width:Math.max(...rows.map(row=>row.width))};
  }
  throw Error('Welcome text layout unavailable');
 }finally{ctx.restore()}
}
export function layoutWelcomeCaption(ctx,text,subtext=DEFAULT_SUBTEXT){
 const title=layoutWelcomeText(ctx,text);
 const subtitle=subtext?layoutWelcomeText(ctx,subtext,760,{family:SUBFONT,start:Math.min(34,Math.max(16,Math.floor(title.fontSize*.56/2)*2)),min:12,wrapAt:34,maxHeight:66}):null;
 const gapBetween=subtitle?12:0;
 const height=title.height+gapBetween+(subtitle?.height||0);
 const width=Math.max(title.width,subtitle?.width||0);
 const boxHeight=Math.max(110,height+54),boxWidth=Math.min(890,Math.max(300,width+88));
 return {title,subtitle,gapBetween,height,boxHeight,boxWidth};
}
function seededRandom(text){
 let seed=2166136261;for(const ch of text){seed=Math.imul(seed^ch.codePointAt(0),16777619)}
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}
function mote(g,x,y,r,color,alpha,white=false){
 const glow=g.createRadialGradient(x,y,0,x,y,r*4);
 glow.addColorStop(0,rgba(color,alpha*.7));glow.addColorStop(1,rgba(color,0));
 g.fillStyle=glow;g.fillRect(x-r*4,y-r*4,r*8,r*8);
 circle(g,x,y,r);g.fillStyle=white?'rgba(255,255,255,'+alpha+')':rgba(color,alpha);g.fill();
}
function spark(g,x,y,r,color){
 g.save();g.translate(x,y);g.shadowColor=rgba(color,.9);g.shadowBlur=14;
 g.beginPath();g.moveTo(0,-r);g.quadraticCurveTo(1,-1,r*.7,0);g.quadraticCurveTo(1,1,0,r);g.quadraticCurveTo(-1,1,-r*.7,0);g.quadraticCurveTo(-1,-1,0,-r);g.fillStyle='rgba(255,255,255,.8)';g.fill();g.restore();
}
function drawParticles(g,color,cx,cy,avatarR,seed){
 const rand=seededRandom(seed);
 for(let i=0;i<58;i++){
  const x=60+rand()*904,y=60+rand()*904,r=1+rand()*3.2,alpha=.12+rand()*.3;
  if(Math.hypot(x-cx,y-cy)<avatarR+22||(y>620&&y<890&&Math.abs(x-cx)<450))continue;
  mote(g,x,y,r,color,alpha,i%5===0);
 }
 for(let i=0;i<22;i++){
  const a=i*Math.PI*2/22+(rand()-.5)*.19,d=avatarR+27+rand()*67;
  const x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d;
  if(y>625)continue;
  mote(g,x,y,1.2+rand()*2.5,color,.32+rand()*.38,i%4===0);
 }
 for(const [dx,dy,r] of [[-205,-119,10],[189,-146,7],[-234,42,5],[207,106,8],[-119,-218,5]])spark(g,cx+dx,cy+dy,r,color);
}
function arcDetail(g,cx,cy,r,start,end,color,width){
 g.save();g.beginPath();g.arc(cx,cy,r,start,end);g.lineCap='round';g.lineWidth=width;g.strokeStyle=color;g.stroke();g.restore();
}
function drawCaption(g,text,subtext,color,cx){
 const {title,subtitle,gapBetween,height,boxWidth:bw,boxHeight:bh}=layoutWelcomeCaption(g,text,subtext);
 const bx=cx-bw/2,by=650;
 rounded(g,bx,by,bw,bh,32);
 g.save();g.shadowColor=rgba(color,.78);g.shadowBlur=34;g.fillStyle='rgba(9,5,12,.86)';g.fill();g.restore();
 const glass=g.createLinearGradient(bx,by,bx,by+bh);glass.addColorStop(0,'rgba(255,255,255,.18)');glass.addColorStop(.38,rgba(color,.14));glass.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=glass;g.fill();
 g.lineWidth=2.5;g.strokeStyle=rgba(color,.84);g.stroke();
 rounded(g,bx+6,by+6,bw-12,bh-12,26);g.strokeStyle='rgba(255,255,255,.13)';g.lineWidth=1;g.stroke();
 g.save();rounded(g,bx+6,by+6,bw-12,bh-12,26);g.clip();
 const shine=g.createLinearGradient(bx,by,bx+bw*.75,by+bh*.35);shine.addColorStop(0,'rgba(255,255,255,.2)');shine.addColorStop(1,'rgba(255,255,255,0)');
 g.beginPath();g.moveTo(bx,by);g.lineTo(bx+bw*.75,by);g.quadraticCurveTo(bx+bw*.25,by+bh*.25,bx,by+bh*.3);g.closePath();g.fillStyle=shine;g.fill();g.restore();
 g.save();g.font=title.fontSize+'px "'+FONT+'"';g.textAlign='left';g.textBaseline='alphabetic';
 const [r,gr,b]=rgb(color),luma=.2126*r+.7152*gr+.0722*b;
 const mix=luma<75?.52:.18;
 const ink='rgb('+[r,gr,b].map(v=>Math.round(v+(255-v)*mix)).join(',')+')';
 let cursor=by+(bh-height)/2;
 for(const row of title.rows){
  const baseline=cursor+row.ascent,origin=cx+(row.left-row.right)/2;
  g.shadowColor=rgba(color,.85);g.shadowBlur=16;g.fillStyle=ink;g.fillText(row.text,origin,baseline);
  cursor+=row.ascent+row.descent+title.gap;
 }
 if(subtitle){
  cursor+=gapBetween-title.gap;
  g.font=subtitle.fontSize+'px "'+SUBFONT+'"';g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=6;g.fillStyle='rgba(255,255,255,.9)';
  for(const row of subtitle.rows){
   g.fillText(row.text,cx+(row.left-row.right)/2,cursor+row.ascent);
   cursor+=row.ascent+row.descent+subtitle.gap;
  }
 }
 g.restore();
}
export async function renderWelcome(options,{loadSource=readWelcomeImage}={}){
 const img=await loadSource(options.image);prepareFont();
 const {text,subtext=DEFAULT_SUBTEXT,color}=options,size=WELCOME_SIZE,canvas=createCanvas(size,size),g=canvas.getContext('2d');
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
 drawParticles(g,color,cx,cy,avatarR,options.image+'|'+text+'|'+color);
 g.save();circle(g,cx,cy,avatarR);g.clip();g.fillStyle='#111';g.fillRect(cx-avatarR,cy-avatarR,avatarR*2,avatarR*2);cover(g,img,cx-avatarR,cy-avatarR,avatarR*2,avatarR*2);g.restore();
 circle(g,cx,cy,avatarR+5);strokeGlow(g,color,5,36);
 circle(g,cx,cy,avatarR+12);g.lineWidth=1.5;g.strokeStyle=rgba(color,.56);g.stroke();
 // Segmented orbital accents and a short specular arc on the outer ring.
 arcDetail(g,cx,cy,avatarR+19,-2.65,-1.78,'rgba(255,255,255,.56)',2);
 arcDetail(g,cx,cy,avatarR+19,.18,.7,rgba(color,.9),2.5);
 arcDetail(g,cx,cy,avatarR+5,3.7,4.8,'rgba(255,255,255,.66)',2);
 drawCaption(g,text,subtext,color,cx);
 g.restore();
 rounded(g,x,y,w,h,r);strokeGlow(g,color,5,34);
 rounded(g,x+6,y+6,w-12,h-12,r-6);g.strokeStyle='rgba(255,255,255,.28)';g.lineWidth=1;g.stroke();
 const bytes=await canvas.encode('png');if(bytes.length>4*1024*1024)throw Object.assign(Error('PNG too large'),{name:'WelcomeTooLarge'});return bytes;
}
