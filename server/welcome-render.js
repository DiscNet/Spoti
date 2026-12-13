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

// Horizontal counterpart: same secure image loader, fonts and rendering primitives.
export const WELCOME_COMPACT_WIDTH=1024,WELCOME_COMPACT_HEIGHT=384;
const COMPACT_DEFAULTS={server:'Comunidade',role:'Novo membro',channel:'#regras',members:null};
export function parseWelcomeCompactQuery(query={},env=process.env){
 const base=parseWelcomeQuery(query,env);
 const info={...COMPACT_DEFAULTS};
 for(const [key,max] of [['server',40],['role',28],['channel',28]]){
  if(query[key]===undefined)continue;
  if(typeof query[key]!=='string'||query[key].length>max*4)throw Error('Parâmetro '+key+' inválido.');
  const value=query[key].normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/gu,' ').trim();
  if(Array.from(value).length>max)throw Error('O parâmetro '+key+' aceita até '+max+' caracteres.');
  info[key]=value||COMPACT_DEFAULTS[key];
 }
 if(query.members!==undefined&&query.members!==''){
  if(typeof query.members!=='string'||!/^\d{1,9}$/.test(query.members))throw Error('Informe members como um número inteiro de 0 a 999999999.');
  info.members=Number(query.members);
 }
 return {...base,...info};
}
export function layoutWelcomeCompact(ctx,text,subtext=DEFAULT_SUBTEXT){
 const title=layoutWelcomeText(ctx,text,554,{start:62,min:14,wrapAt:50,maxHeight:94});
 const subtitle=subtext?layoutWelcomeText(ctx,subtext,554,{family:SUBFONT,start:Math.min(27,Math.max(14,Math.floor(title.fontSize*.58/2)*2)),min:11,wrapAt:27,maxHeight:54}):null;
 const gap=subtitle?10:0,height=title.height+gap+(subtitle?.height||0);
 return {title,subtitle,gap,height,boxHeight:Math.max(112,height+38),boxWidth:622};
}
// Tapered pigment ribbons and dry bristles, kept behind the portrait and typography.
function compactBrush(g,color,seed){
 const rand=seededRandom(seed+'|brush');
 g.save();g.translate(142,190);g.rotate(-.52);
 for(let i=0;i<7;i++){
  const y=-106+i*31,offset=(rand()-.5)*36;
  const grad=g.createLinearGradient(-255,y,238,y+12);
  grad.addColorStop(0,rgba(color,0));grad.addColorStop(.34,rgba(color,.10+i*.008));grad.addColorStop(.68,rgba(color,.19));grad.addColorStop(1,rgba(color,0));
  g.beginPath();g.moveTo(-255,y+offset);g.bezierCurveTo(-112,y-28,103,y-16,238,y+4);
  g.bezierCurveTo(95,y+18,-98,y+28,-255,y+offset);g.closePath();g.fillStyle=grad;g.fill();
 }
 g.lineCap='round';
 for(let i=0;i<48;i++){
  const y=-112+rand()*224,x=-240+rand()*105,length=100+rand()*260;
  g.strokeStyle=i%8===0?'rgba(255,255,255,.15)':rgba(color,.06+rand()*.15);g.lineWidth=.4+rand()*1.8;
  g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+length*.55,y-9,x+length,y+(rand()-.5)*12);g.stroke();
 }
 g.restore();
 // A second short dry-brush accent framing the lower-right corner.
 g.save();g.translate(945,327);g.rotate(-.35);
 for(let i=0;i<22;i++){const yy=-18+rand()*40,xx=-125+rand()*50;g.strokeStyle=rgba(color,.07+rand()*.18);g.lineWidth=.6+rand()*2;g.beginPath();g.moveTo(xx,yy);g.lineTo(xx+95+rand()*65,yy-4);g.stroke()}
 g.restore();
}
function compactIcon(g,kind,x,y,color){
 g.save();g.translate(x,y);g.strokeStyle=color;g.fillStyle=color;g.lineWidth=1.65;g.lineCap='round';g.lineJoin='round';
 if(kind==='server'){
  for(let i=0;i<2;i++){rounded(g,-9,-9+i*10,18,7,2);g.stroke();circle(g,-5,-5.5+i*10,1);g.fill();g.beginPath();g.moveTo(0,-5.5+i*10);g.lineTo(5,-5.5+i*10);g.stroke()}
 }else if(kind==='shield'){
  g.beginPath();g.moveTo(0,-10);g.lineTo(8,-6);g.lineTo(8,0);g.quadraticCurveTo(7,6,0,10);g.quadraticCurveTo(-7,6,-8,0);g.lineTo(-8,-6);g.closePath();g.stroke();
  g.beginPath();g.moveTo(-3,0);g.lineTo(-.5,3);g.lineTo(4,-2);g.stroke();
 }else if(kind==='channel'){
  g.beginPath();g.moveTo(-3,-9);g.lineTo(-5,9);g.moveTo(5,-9);g.lineTo(3,9);g.moveTo(-9,-3);g.lineTo(9,-3);g.moveTo(-9,4);g.lineTo(9,4);g.stroke();
 }else if(kind==='users'){
  circle(g,-3,-5,3.5);g.stroke();g.beginPath();g.arc(-3,6,6,Math.PI,2*Math.PI);g.stroke();g.beginPath();g.arc(5,-4,2.5,-Math.PI/2,Math.PI/2);g.stroke();g.beginPath();g.moveTo(5,1);g.quadraticCurveTo(10,2,10,7);g.stroke();
 }else{
  circle(g,0,0,8);g.stroke();g.beginPath();g.moveTo(-8,0);g.lineTo(8,0);g.moveTo(0,-8);g.quadraticCurveTo(-7,0,0,8);g.moveTo(0,-8);g.quadraticCurveTo(7,0,0,8);g.stroke();
 }
 g.restore();
}
function compactSingleLine(g,text,x,y,maxWidth,{size=18,family=SUBFONT,color='#fff'}={}){
 g.save();g.textAlign='left';g.textBaseline='alphabetic';
 let fs=size;
 for(;fs>=10;fs--){g.font=fs+'px "'+family+'"';if(inkMetrics(g,text,fs).width<=maxWidth)break}
 g.font=Math.max(10,fs)+'px "'+family+'"';
 let label=text;
 if(inkMetrics(g,label,Math.max(10,fs)).width>maxWidth){
  const clusters=Array.from(segmenter.segment(label),x=>x.segment);
  do{clusters.pop();label=clusters.join('')+'…'}while(clusters.length&&g.measureText(label).width>maxWidth);
 }
 g.fillStyle=color;g.fillText(label,x,y);g.restore();
}
function compactInfoCell(g,x,y,w,icon,label,value,color){
 rounded(g,x,y,w,54,12);g.fillStyle='rgba(8,6,13,.71)';g.fill();g.strokeStyle=rgba(color,.28);g.lineWidth=1;g.stroke();
 rounded(g,x+9,y+10,34,34,9);g.fillStyle=rgba(color,.15);g.fill();g.strokeStyle=rgba(color,.42);g.stroke();
 compactIcon(g,icon,x+26,y+27,'#f8eef3');
 compactSingleLine(g,label,x+51,y+20,w-61,{size:12,family:SUBFONT,color:'#d4bdc9'});
 compactSingleLine(g,value,x+51,y+40,w-61,{size:18,family:FONT,color:'#fff'});
}
export async function renderWelcomeCompact(options,{loadSource=readWelcomeImage}={}){
 const img=await loadSource(options.image);prepareFont();
 const {text,subtext=DEFAULT_SUBTEXT,color,server=COMPACT_DEFAULTS.server,role=COMPACT_DEFAULTS.role,channel=COMPACT_DEFAULTS.channel,members=null}=options,W=WELCOME_COMPACT_WIDTH,H=WELCOME_COMPACT_HEIGHT;
 const canvas=createCanvas(W,H),g=canvas.getContext('2d');
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 const x=18,y=18,w=W-36,h=H-36,r=42,cx=181,cy=192,ar=105;
 const seed=options.image+'|'+text+'|'+color+'|compact';
 g.save();rounded(g,x,y,w,h,r);g.clip();
 g.fillStyle='#100d14';g.fillRect(x,y,w,h);cover(g,img,x,y,w,h);
 const dark=g.createLinearGradient(x,0,W,0);
 dark.addColorStop(0,'rgba(0,0,0,.47)');dark.addColorStop(.36,'rgba(0,0,0,.67)');dark.addColorStop(1,'rgba(0,0,0,.84)');g.fillStyle=dark;g.fillRect(x,y,w,h);
 const halo=g.createRadialGradient(cx,cy,ar*.55,cx,cy,ar+100);
 halo.addColorStop(0,rgba(color,.49));halo.addColorStop(.48,rgba(color,.24));halo.addColorStop(1,rgba(color,0));g.fillStyle=halo;g.fillRect(x,y,w,h);
 compactBrush(g,color,seed);
 g.beginPath();g.moveTo(x,y);g.lineTo(715,y);g.bezierCurveTo(550,61,330,67,226,118);g.bezierCurveTo(125,165,59,208,x,246);g.closePath();
 const light=g.createLinearGradient(65,18,415,207);
 light.addColorStop(0,'rgba(255,255,255,.31)');light.addColorStop(.48,'rgba(255,255,255,.10)');light.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=light;g.fill();
 const l=layoutWelcomeCompact(g,text,subtext),bx=344,by=168-l.boxHeight/2,bw=l.boxWidth,bh=l.boxHeight;
 const rand=seededRandom(seed);
 for(let i=0;i<78;i++){
  const px=40+rand()*(W-80),py=35+rand()*(H-70),pr=.8+rand()*2.6,alpha=.12+rand()*.4;
  if(Math.hypot(px-cx,py-cy)<ar+15||px>bx-10&&px<bx+bw+10&&py>by-12&&py<by+bh+12||px>334&&py>276)continue;
  mote(g,px,py,pr,color,alpha,i%5===0);
 }
 for(const [dx,dy,s] of [[-123,-96,7],[123,-92,9],[121,110,5],[-120,86,5]])spark(g,cx+dx,cy+dy,s,color);
 // Orbital ticks, engraved rings, and a warm edge highlight.
 circle(g,cx,cy,ar+24);g.lineWidth=1;g.strokeStyle=rgba(color,.22);g.stroke();
 for(let i=0;i<48;i++){const a=i*Math.PI/24,rr=ar+24,len=i%6===0?6:3;g.beginPath();g.moveTo(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr);g.lineTo(cx+Math.cos(a)*(rr+len),cy+Math.sin(a)*(rr+len));g.lineWidth=1;g.strokeStyle=rgba(color,i%6===0?.65:.23);g.stroke()}
 g.save();circle(g,cx,cy,ar);g.clip();g.fillStyle='#111';g.fillRect(cx-ar,cy-ar,ar*2,ar*2);cover(g,img,cx-ar,cy-ar,ar*2,ar*2);g.restore();
 circle(g,cx,cy,ar+4);strokeGlow(g,color,4,25);
 circle(g,cx,cy,ar+11);g.lineWidth=1.3;g.strokeStyle=rgba(color,.54);g.stroke();
 arcDetail(g,cx,cy,ar+16,-2.85,-1.65,'rgba(255,255,255,.54)',1.8);
 arcDetail(g,cx,cy,ar+16,.22,1.15,rgba(color,.87),2);
 // Header: actual server name supplied by caller, never inferred from a URL.
 compactIcon(g,'server',356,47,rgba(color,.95));
 compactSingleLine(g,server,375,53,460,{size:20,family:FONT,color:'#f7edf2'});
 g.beginPath();g.moveTo(344,64);g.lineTo(966,64);g.strokeStyle=rgba(color,.26);g.lineWidth=1;g.stroke();
 // Main caption plate.
 rounded(g,bx,by,bw,bh,24);
 g.save();g.shadowColor=rgba(color,.55);g.shadowBlur=22;g.fillStyle='rgba(9,5,12,.83)';g.fill();g.restore();
 const glass=g.createLinearGradient(bx,by,bx+bw*.35,by+bh);
 glass.addColorStop(0,'rgba(255,255,255,.17)');glass.addColorStop(.4,rgba(color,.11));glass.addColorStop(1,'rgba(0,0,0,.27)');g.fillStyle=glass;g.fill();
 g.strokeStyle=rgba(color,.65);g.lineWidth=2;g.stroke();
 rounded(g,bx+5,by+5,bw-10,bh-10,19);g.strokeStyle='rgba(255,255,255,.13)';g.lineWidth=1;g.stroke();
 g.save();rounded(g,bx+5,by+5,bw-10,bh-10,19);g.clip();
 const gloss=g.createLinearGradient(bx,by,bx+bw*.8,by+bh*.4);gloss.addColorStop(0,'rgba(255,255,255,.17)');gloss.addColorStop(1,'rgba(255,255,255,0)');
 g.beginPath();g.moveTo(bx,by);g.lineTo(bx+bw*.8,by);g.quadraticCurveTo(bx+bw*.3,by+bh*.25,bx,by+bh*.42);g.closePath();g.fillStyle=gloss;g.fill();g.restore();
 const [red,green,blue]=rgb(color),mix=(.2126*red+.7152*green+.0722*blue)<75?.56:.2;
 const ink='rgb('+[red,green,blue].map(v=>Math.round(v+(255-v)*mix)).join(',')+')';
 g.save();g.textAlign='left';g.textBaseline='alphabetic';
 let cursor=by+(bh-l.height)/2;
 g.font=l.title.fontSize+'px "'+FONT+'"';g.shadowColor=rgba(color,.85);g.shadowBlur=12;g.fillStyle=ink;
 for(const row of l.title.rows){g.fillText(row.text,bx+34+row.left,cursor+row.ascent);cursor+=row.ascent+row.descent+l.title.gap}
 if(l.subtitle){
  cursor+=l.gap-l.title.gap;g.font=l.subtitle.fontSize+'px "'+SUBFONT+'"';g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=5;g.fillStyle='rgba(255,255,255,.9)';
  for(const row of l.subtitle.rows){g.fillText(row.text,bx+34+row.left,cursor+row.ascent);cursor+=row.ascent+row.descent+l.subtitle.gap}
 }
 g.restore();
 // Compact information rail. No fictitious member count if not supplied.
 const cellY=291,cellW=200;
 compactInfoCell(g,344,cellY,cellW,'shield','CARGO',role,color);
 compactInfoCell(g,555,cellY,cellW,'channel','CANAL',channel,color);
 compactInfoCell(g,766,cellY,cellW,members===null?'globe':'users',members===null?'ESPAÇO':'MEMBROS',members===null?'Comunidade':new Intl.NumberFormat('pt-BR').format(members),color);
 g.restore();
 rounded(g,x,y,w,h,r);strokeGlow(g,color,4,26);
 rounded(g,x+5,y+5,w-10,h-10,r-5);g.strokeStyle='rgba(255,255,255,.26)';g.lineWidth=1;g.stroke();
 // Short corner highlights on the exterior stroke.
 g.save();g.lineCap='round';g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.5;
 g.beginPath();g.moveTo(76,23);g.lineTo(232,23);g.moveTo(792,361);g.lineTo(948,361);g.stroke();g.restore();
 const bytes=await canvas.encode('png');if(bytes.length>4*1024*1024)throw Object.assign(Error('PNG too large'),{name:'WelcomeTooLarge'});return bytes;
}
