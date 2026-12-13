import {loadImage,GlobalFonts} from '@napi-rs/canvas';
import {createRequire} from 'node:module';
import {renderCard,glass,stroke,gradient,roundBox,sparkle} from './welcome-art.js';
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
 if(query.scale!==undefined&&query.scale!=='1'&&query.scale!=='2')throw Error('Use escala 1 ou 2.');
 return {image,text,subtext,color:color.toLowerCase(),...(query.scale==='2'?{scale:2}:{})};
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

const square = {width: WELCOME_SIZE, height: WELCOME_SIZE, compact: false,
  inset: 22, radius: 70, cx: 512, cy: 376, avatar: 196};
const banner = {width: WELCOME_COMPACT_WIDTH, height: WELCOME_COMPACT_HEIGHT, compact: true,
  inset: 18, radius: 42, cx: 181, cy: 192, avatar: 111};
const segmenter = new Intl.Segmenter('pt-BR', {granularity: 'grapheme'});

function setFont(g, size, family) {
  g.font = size + 'px "' + family + '"';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

// Align to the visible ink, including accents and descenders.
function inkMetrics(g, text, size) {
  const m = g.measureText(text);
  const left = m.actualBoundingBoxLeft ?? 0;
  const right = m.actualBoundingBoxRight ?? m.width;
  return {
    text, left, right, width: Math.max(m.width, left + right),
    ascent: Math.max(0, m.actualBoundingBoxAscent || size * .78),
    descent: Math.max(0, m.actualBoundingBoxDescent ?? size * .12)
  };
}

// Prefer two balanced lines to a packed first line and a stranded last
// word. Only split inside a word when it exceeds an entire line.
function balancedLines(text, measure, maxWidth) {
  const words = text.split(' ');
  const breaks = words.some(word => measure(word).width > maxWidth)
    ? Array.from(segmenter.segment(text), item => item.index).slice(1)
    : Array.from(text.matchAll(/ /g), item => item.index);
  let best, difference = Infinity;
  for (const at of breaks) {
    const a = measure(text.slice(0, at).trimEnd());
    if (a.width > maxWidth) break;
    const b = measure(text.slice(at).trimStart());
    if (!a.text || !b.text || b.width > maxWidth) continue;
    const delta = Math.abs(a.width - b.width);
    if (delta < difference) {
      best = [a, b];
      difference = delta;
    }
  }
  return best;
}

export function layoutWelcomeText(g, text, maxWidth = 790,
  {family = FONT, start = 84, min = 18, wrapAt = 62, maxHeight = 164} = {}) {
  prepareFont();
  g.save();
  try {
    for (let size = start; size >= min; size -= 2) {
      setFont(g, size, family);
      const measure = value => inkMetrics(g, value, size);
      const row = measure(text);
      let rows = [row];
      if (row.width > maxWidth) {
        if (size > wrapAt || row.width > 2 * maxWidth + size) continue;
        rows = balancedLines(text, measure, maxWidth);
        if (!rows) continue;
      }
      const gap = Math.round(size * .20);
      const height = rows.reduce((sum, line) => sum + line.ascent + line.descent, 0) + gap * (rows.length - 1);
      if (height <= maxHeight) {
        return {fontSize: size, rows, height, gap, width: Math.max(...rows.map(line => line.width))};
      }
    }
    throw Error('Welcome text layout unavailable');
  } finally {
    g.restore();
  }
}

export function layoutWelcomeCaption(g, text, subtext = DEFAULT_SUBTEXT) {
  const title = layoutWelcomeText(g, text);
  const subtitle = subtext ? layoutWelcomeText(g, subtext, 760, {
    family: SUBFONT, start: Math.min(38, Math.floor(title.fontSize / 2) * 2), min: 12, wrapAt: 32, maxHeight: 72
  }) : null;
  const gapBetween = subtitle ? 18 : 0;
  const height = title.height + gapBetween + (subtitle?.height || 0);
  const width = Math.max(title.width, subtitle?.width || 0);
  const boxHeight = Math.min(300, Math.max(subtitle ? 198 : 152, height + 62));
  const boxWidth = Math.min(890, Math.max(480, width + 116));
  return {title, subtitle, gapBetween, height, boxHeight, boxWidth};
}

export function layoutWelcomeCompact(g, text, subtext = DEFAULT_SUBTEXT) {
  const title = layoutWelcomeText(g, text, 554, {start: 64, min: 14, wrapAt: 46, maxHeight: 94});
  const subtitle = subtext ? layoutWelcomeText(g, subtext, 554, {
    family: SUBFONT, start: Math.min(28, title.fontSize), min: 10, wrapAt: 24, maxHeight: 54
  }) : null;
  const gap = subtitle ? 14 : 0;
  const height = title.height + gap + (subtitle?.height || 0);
  return {title, subtitle, gap, height, boxHeight: Math.max(subtitle ? 154 : 132, height + 34), boxWidth: 622};
}

function caption(g, layout, x, y, p, compact) {
  const {title, subtitle, boxWidth: w, boxHeight: h} = layout;
  glass(g, x, y, w, h, p, compact);
  let top = y + (h - layout.height) / 2;
  function lines(block, family, paint) {
    setFont(g, block.fontSize, family);
    g.fillStyle = paint;
    for (const row of block.rows) {
      const left = compact ? x + 34 + row.left : x + (w + row.left - row.right) / 2;
      g.fillText(row.text, Math.round(left * 2) / 2, Math.round((top + row.ascent) * 2) / 2);
      top += row.ascent + row.descent + block.gap;
    }
    top -= block.gap;
  }
  // Keep the light off the glyph edges. Even a very dark accent gets
  // a bright title and a neutral, high-contrast second line.
  lines(title, FONT, gradient(g, x, top, x, top + title.height, [
    [0, '#ffffff'], [.5, p.tint(.88)], [1, p.tint(.61)]
  ]));
  if (subtitle) {
    top += compact ? layout.gap : layout.gapBetween;
    lines(subtitle, SUBFONT, '#f5f2fb');
  }
}

function squareType(g, {text, subtext}, p, {cx}) {
  const l = layoutWelcomeCaption(g, text, subtext);
  const x = Math.round(cx - l.boxWidth / 2);
  const y = Math.round(Math.min(662, 948 - l.boxHeight));
  caption(g, l, x, y, p, false);
}

function compactIcon(g,kind,x,y,color){
 g.save();g.translate(x,y);g.strokeStyle=color;g.fillStyle=color;g.lineWidth=1.65;g.lineCap='round';g.lineJoin='round';
 if(kind==='server'){
  for(let i=0;i<2;i++){roundBox(g,-9,-9+i*10,18,7,2);g.stroke();g.beginPath();g.arc(-5,-5.5+i*10,1,0,Math.PI*2);g.fill();g.beginPath();g.moveTo(0,-5.5+i*10);g.lineTo(5,-5.5+i*10);g.stroke()}
 }else if(kind==='shield'){
  g.beginPath();g.moveTo(0,-10);g.lineTo(8,-6);g.lineTo(8,0);g.quadraticCurveTo(7,6,0,10);g.quadraticCurveTo(-7,6,-8,0);g.lineTo(-8,-6);g.closePath();g.stroke();
  g.beginPath();g.moveTo(-3,0);g.lineTo(-.5,3);g.lineTo(4,-2);g.stroke();
 }else if(kind==='channel'){
  g.beginPath();g.moveTo(-3,-9);g.lineTo(-5,9);g.moveTo(5,-9);g.lineTo(3,9);g.moveTo(-9,-3);g.lineTo(9,-3);g.moveTo(-9,4);g.lineTo(9,4);g.stroke();
 }else if(kind==='users'){
  g.beginPath();g.arc(-3,-5,3.5,0,Math.PI*2);g.stroke();g.beginPath();g.arc(-3,6,6,Math.PI,2*Math.PI);g.stroke();g.beginPath();g.arc(5,-4,2.5,-Math.PI/2,Math.PI/2);g.stroke();g.beginPath();g.moveTo(5,1);g.quadraticCurveTo(10,2,10,7);g.stroke();
 }else{
  g.beginPath();g.arc(0,0,8,0,Math.PI*2);g.stroke();g.beginPath();g.moveTo(-8,0);g.lineTo(8,0);g.moveTo(0,-8);g.quadraticCurveTo(-7,0,0,8);g.moveTo(0,-8);g.quadraticCurveTo(7,0,0,8);g.stroke();
 }
 g.restore();
}


function singleLine(g, text, x, baseline, maxWidth, size, color) {
  let label = text;
  while (true) {
    setFont(g, size, FONT);
    if (inkMetrics(g, text, size).width <= maxWidth || size <= 12) break;
    size--;
  }
  if (inkMetrics(g, text, size).width > maxWidth) {
    const clusters = Array.from(segmenter.segment(text), part => part.segment);
    do {
      clusters.pop();
      label = clusters.join('') + '…';
    } while (clusters.length && inkMetrics(g, label, size).width > maxWidth);
  }
  g.fillStyle = color;
  g.fillText(label, x, baseline);
  return inkMetrics(g, label, size).width;
}

function info(g, x, icon, label, value, p) {
  const y = 305;
  roundBox(g, x, y - 21, 42, 42, 14);
  g.fillStyle = p.light(.16);
  g.fill();
  stroke(g, 1.2, p.tint(.33, .42));
  g.save();
  g.translate(x + 21, y);
  g.scale(1.12, 1.12);
  compactIcon(g, icon, 0, 0, p.tint(.65));
  g.restore();
  // A long role or channel is easier to read over two lines than
  // compressed into one. Keep emoji and combining sequences together.
  for (let size = 16; size >= 10; size--) {
    setFont(g, size, FONT);
    const measure = text => inkMetrics(g, text, size);
    if (measure(value).width <= 142) break;
    const rows = balancedLines(value, measure, 142);
    if (!rows) continue;
    singleLine(g, label, x + 54, y - 11, 135, 14, p.tint(.69));
    rows.forEach((row, i) => singleLine(g, row.text, x + 54, y + 9 + i * (size + 3), 142, size, '#fff'));
    return;
  }
  singleLine(g, label, x + 54, y - 6, 135, 14, p.tint(.69));
  singleLine(g, value, x + 54, y + 20, 142, 21, '#ffffff');
}

function bannerType(g, options, p) {
  const {text, subtext, server = COMPACT_DEFAULTS.server, role = COMPACT_DEFAULTS.role,
    channel = COMPACT_DEFAULTS.channel, members = null} = options;
  const l = layoutWelcomeCompact(g, text, subtext);
  const x = 344, y = Math.round(168 - l.boxHeight / 2);
  compactIcon(g, 'server', x + 12, 49, p.tint(.57));
  const nameWidth = singleLine(g, server, x + 34, 57, 498, 23, '#fff');
  const start = x + 54 + nameWidth, end = x + l.boxWidth;
  g.beginPath();
  g.moveTo(start, 49);
  g.lineTo(end - 26, 49);
  stroke(g, 1.5, gradient(g, start, 49, end, 49, [[0, p.tint(.41, .58)], [1, p.light(.12)]]));
  sparkle(g, end - 9, 49, 9, p);
  caption(g, l, x, y, p, true);
  info(g, x, 'shield', 'CARGO', role, p);
  info(g, x + 211, 'channel', 'CANAL', channel, p);
  if (members === null) info(g, x + 422, 'globe', 'ESPAÇO', 'Comunidade', p);
  else info(g, x + 422, 'users', 'MEMBROS', new Intl.NumberFormat('pt-BR').format(members), p);
}

export async function renderWelcome(options, {loadSource = readWelcomeImage} = {}) {
  const image = await loadSource(options.image);
  prepareFont();
  return renderCard(image, options, square, squareType);
}

export async function renderWelcomeCompact(options, {loadSource = readWelcomeImage} = {}) {
  const image = await loadSource(options.image);
  prepareFont();
  return renderCard(image, options, banner, bannerType);
}
