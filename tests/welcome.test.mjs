import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {parseWelcomeQuery,readWelcomeImage,renderWelcome,rasterDimensions,layoutWelcomeText,layoutWelcomeCaption,layoutWelcomeCompact,renderWelcomeCompact,parseWelcomeCompactQuery} from '../server/welcome-render.js';
const url='https://www.vimobr.space/uploaded/'+'a'.repeat(32)+'/12345678-1234-1234-1234-123456789abc.png';
test('welcome accepts public upload and Discord image links, rejects other hosts and invalid input',()=>{
 assert.deepEqual(parseWelcomeQuery({image:url}),{image:url,text:'Seja bem vindo!',subtext:'Siga as regras e aproveite bem!',color:'#ff2525'});
 assert.equal(parseWelcomeQuery({image:'https://cdn.discordapp.com/avatars/123/abcdef.png?size=512',text:'Olá Vimo',color:'#CCAAFF'}).text,'Olá Vimo');
 for(const image of ['http://www.vimobr.space/a.png','https://127.0.0.1/a.png','https://www.vimobr.space.evil.com/a.png','https://www.vimobr.space/api/account','https://cdn.discordapp.com/other.png','https://cdn.discordapp.com@localhost/avatars/123/abcdef.png',url+'?x=1'])assert.throws(()=>parseWelcomeQuery({image}));
 assert.throws(()=>parseWelcomeQuery({image:url,text:'x'.repeat(61)}));assert.throws(()=>parseWelcomeQuery({image:url,color:'red'}));
});
test('source fetch is bounded, no redirects or caller credentials',async()=>{
 const canvas=createCanvas(32,32);canvas.getContext('2d').fillRect(0,0,32,32);const png=await canvas.encode('png');
 assert.deepEqual(rasterDimensions(png,'image/png'),[32,32]);
 const img=await readWelcomeImage(url,{request:async(u,opts)=>{assert.equal(u,url);assert.equal(opts.redirect,'error');assert.ok(!opts.headers.Authorization);return new Response(png,{headers:{'content-type':'image/png'}})}});
 assert.equal(img.width,32);
 await assert.rejects(readWelcomeImage(url,{request:async()=>new Response('<svg/>',{headers:{'content-type':'image/svg+xml'}})}),{name:'WelcomeImageError'});
 await assert.rejects(readWelcomeImage(url,{request:async()=>new Response(png,{headers:{'content-type':'image/png','content-length':'4000000'}})}),{name:'WelcomeImageError'});
});
test('renders real 1024 PNG with transparent exterior, red frame and portrait',async()=>{
 const source=createCanvas(400,400),c=source.getContext('2d');c.fillStyle='#326fce';c.fillRect(0,0,400,400);
 const png=await renderWelcome(parseWelcomeQuery({image:url}),{loadSource:async()=>source});
 assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),1024);
 const out=createCanvas(1024,1024),g=out.getContext('2d');g.drawImage(await loadImage(png),0,0);
 assert.ok(g.getImageData(0,0,1,1).data[3]<32);
 const center=g.getImageData(512,445,1,1).data;assert.ok(center[2]>center[0]+80);
 const border=g.getImageData(512,22,1,1).data;assert.ok(border[0]>border[2]+100);
});
test('welcome reuses authenticated image function and docs console',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/api/welcome'&&r.destination==='/api/brat?format=welcome'));
 const api=read('api/brat.js');assert.ok(api.indexOf('await authorizeApiKey')<api.indexOf('await renderWelcome'));
 assert.ok(read('docs.html').includes('id="welcome-form"'));assert.ok(read('docs.js').includes("mountBratConsole('welcome','/api/welcome','png')"));
});

test('caption uses real ink bounds and fits accents, descenders and long words',()=>{
 const g=createCanvas(1024,1024).getContext('2d');
 for(const text of ['Seja bem vindo!','Olá, João! À bientôt, gyp','W'.repeat(60),'Bem-vindo ao VimoBr, esperamos que tenha uma ótima experiência']){
  const layout=layoutWelcomeText(g,text);
  assert.ok(layout.rows.length>=1&&layout.rows.length<=2);
  assert.ok(layout.width<=790&&layout.height<=164);
  assert.ok(layout.rows.every(r=>r.ascent>0&&r.descent>=0&&Number.isFinite(r.left)&&Number.isFinite(r.right)));
  assert.equal(layout.rows.map(r=>r.text).join('').replace(/\s/g,''),text.replace(/\s/g,''));
 }
});
test('welcome decoration is deterministic and long messages render as valid PNG',async()=>{
 const canvas=createCanvas(96,96),g=canvas.getContext('2d');g.fillStyle='#183044';g.fillRect(0,0,96,96);
 const options=parseWelcomeQuery({image:url,text:'Olá, João! Seja muito bem-vindo ao nosso servidor.',color:'#5522ff'});
 const deps={loadSource:async()=>canvas};
 const a=await renderWelcome(options,deps),b=await renderWelcome(options,deps);
 assert.deepEqual(a,b);
 assert.equal(a.readUInt32BE(16),1024);
});

test('subtitle defaults, normalizes custom text and can be hidden explicitly',()=>{
 assert.equal(parseWelcomeQuery({image:url,subtext:'  Leia   as regras!  '}).subtext,'Leia as regras!');
 assert.equal(parseWelcomeQuery({image:url,subtext:''}).subtext,'');
 assert.throws(()=>parseWelcomeQuery({image:url,subtext:'a'.repeat(91)}));
 assert.throws(()=>parseWelcomeQuery({image:url,subtext:['a','b']}));
});
test('caption fits title and subtitle in card, including long unbroken text',()=>{
 const g=createCanvas(1024,1024).getContext('2d');
 for(const [title,subtitle] of [['Seja bem vindo!','Siga as regras e aproveite bem!'],['W'.repeat(60),'W'.repeat(90)],['Olá, João!','Aproveite a experiência!']]){
  const l=layoutWelcomeCaption(g,title,subtitle);
  assert.ok(l.subtitle&&l.subtitle.fontSize<=l.title.fontSize);
  assert.ok(l.boxHeight+650<=950&&l.boxWidth<=890);
  assert.ok(l.subtitle.rows.length<=2);
  assert.equal(l.subtitle.rows.map(r=>r.text).join('').replace(/\s/g,''),subtitle.replace(/\s/g,''));
 }
 assert.equal(layoutWelcomeCaption(g,'Olá','').subtitle,null);
});
test('subtitle renders visible pixels and docs sends subtext without affecting BRAT',async()=>{
 const src=createCanvas(96,96);src.getContext('2d').fillRect(0,0,96,96);
 const opts=parseWelcomeQuery({image:url}),deps={loadSource:async()=>src};
 const a=await renderWelcome(opts,deps),b=await renderWelcome({...opts,subtext:''},deps);
 assert.notDeepEqual(a,b);
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(read('docs.html').includes('id="welcome-subtext"'));
 assert.ok(read('docs.js').includes("u.searchParams.set('subtext',subtext.value.trim())"));
});

test('compact caption fits two rows each and retains complete text',()=>{
 const g=createCanvas(1024,384).getContext('2d');
 for(const [text,subtext] of [['Seja bem vindo!','Siga as regras e aproveite bem!'],['W'.repeat(60),'W'.repeat(90)],['Olá, João!','']]){
  const l=layoutWelcomeCompact(g,text,subtext);
  assert.ok(l.boxHeight<=268&&l.boxWidth===622&&l.title.width<=554);
  assert.equal(l.title.rows.map(r=>r.text).join('').replace(/\s/g,''),text.replace(/\s/g,''));
  if(subtext){assert.ok(l.subtitle.width<=554);assert.equal(l.subtitle.rows.map(r=>r.text).join('').replace(/\s/g,''),subtext.replace(/\s/g,''))}else assert.equal(l.subtitle,null);
 }
});
test('compact renderer emits real landscape PNG and keeps avatar on left',async()=>{
 const src=createCanvas(96,96),g=src.getContext('2d');g.fillStyle='#326fce';g.fillRect(0,0,96,96);
 const opts=parseWelcomeQuery({image:url}),deps={loadSource:async()=>src};
 const a=await renderWelcomeCompact(opts,deps),b=await renderWelcomeCompact({...opts,subtext:''},deps);
 assert.equal(a.readUInt32BE(16),1024);assert.equal(a.readUInt32BE(20),384);assert.notDeepEqual(a,b);
 const out=createCanvas(1024,384),ctx=out.getContext('2d');ctx.drawImage(await loadImage(a),0,0);
 const center=ctx.getImageData(181,192,1,1).data;assert.ok(center[2]>center[0]+80);
 const border=ctx.getImageData(512,18,1,1).data;assert.ok(border[0]>border[2]+100);
 assert.ok(ctx.getImageData(0,0,1,1).data[3]<32);
});
test('compact uses same authenticated image handler, distinct filename and Docs console',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/api/welcome-compact'&&r.destination==='/api/brat?format=welcome-compact'));
 const api=read('api/brat.js');assert.ok(api.indexOf('await authorizeApiKey')<api.indexOf('await renderWelcomeCompact(options)'));assert.ok(api.includes("welcome-compact.png"));
 assert.ok(read('docs.html').includes('id="welcome-compact-form"'));assert.ok(read('docs.js').includes("mountBratConsole('welcome-compact','/api/welcome-compact','png')"));
});

test('compact metadata validates inputs, stays separate from square welcome and does not invent a count',()=>{
 const base=parseWelcomeCompactQuery({image:url});
 assert.equal(base.members,null);assert.equal(base.role,'Novo membro');assert.equal(base.channel,'#regras');
 const custom=parseWelcomeCompactQuery({image:url,server:'  Vimo   BR ',role:'Visitante',channel:'#geral',members:'12345'});
 assert.equal(custom.server,'Vimo BR');assert.equal(custom.members,12345);
 assert.equal(parseWelcomeCompactQuery({image:url,members:'0'}).members,0);
 for(const members of ['-1','1.5','1000000000','abc',['12']])assert.throws(()=>parseWelcomeCompactQuery({image:url,members}));
 assert.throws(()=>parseWelcomeCompactQuery({image:url,server:'x'.repeat(41)}));
 assert.ok(!Object.hasOwn(parseWelcomeQuery({image:url,server:'Test'}),'server'));
});
test('compact design responds to supplied metadata and fits the reserved caption band',async()=>{
 const src=createCanvas(96,96);src.getContext('2d').fillRect(0,0,96,96);
 const deps={loadSource:async()=>src},opts=parseWelcomeCompactQuery({image:url});
 const a=await renderWelcomeCompact(opts,deps),b=await renderWelcomeCompact({...opts,server:'VimoBr',role:'Visitante',channel:'#geral',members:1452},deps);
 assert.notDeepEqual(a,b);assert.deepEqual(a,await renderWelcomeCompact(opts,deps));
 const l=layoutWelcomeCompact(createCanvas(1024,384).getContext('2d'),'W'.repeat(60),'W'.repeat(90));
 assert.ok(l.boxHeight<=196);
 assert.ok(168-l.boxHeight/2>=70&&168+l.boxHeight/2<=266);
});

test('both Welcome routes keep legacy dimensions by default and accept only the two documented scales',()=>{
 for(const parse of [parseWelcomeQuery,parseWelcomeCompactQuery]){
  assert.deepEqual(parse({image:url,scale:'1'}),parse({image:url}));
  assert.equal(parse({image:url,scale:'2'}).scale,2);
  for(const scale of ['','0','3','2.0','-1','1e9',['1','2']]){
   assert.throws(()=>parse({image:url,scale}),/escala/);
  }
 }
});

test('2× PNGs preserve transparent corners and both ends of a wide transparent logo',async()=>{
 const logo=createCanvas(400,120),paint=logo.getContext('2d');
 // A square crop would lose the red and blue marks entirely.
 paint.fillStyle='#ff0000';paint.fillRect(10,40,50,40);
 paint.fillStyle='#00ff00';paint.fillRect(60,40,280,40);
 paint.fillStyle='#0000ff';paint.fillRect(340,40,50,40);
 for(const [parse,render,h,cx,cy] of [
  [parseWelcomeQuery,renderWelcome,2048,1024,752],
  [parseWelcomeCompactQuery,renderWelcomeCompact,768,362,384]
 ]){
  const opts=parse({image:url,scale:'2',server:'VimoBr',channel:'#apresente-se-a-comunidade',role:'Colaborador da comunidade'});
  const bytes=await render(opts,{loadSource:async()=>logo});
  assert.deepEqual(rasterDimensions(bytes,'image/png'),[2048,h]);
  assert.ok(bytes.length<=4*1024*1024);
  const g=createCanvas(2048,h).getContext('2d');
  g.drawImage(await loadImage(bytes),0,0);
  assert.ok(g.getImageData(0,0,1,1).data[3]<32);
  const pixels=g.getImageData(0,cy,2048,1).data;
  assert.equal(pixels[cx*4+1],255);
  const hasMark=(start,end,channel)=>{
   for(let x=start;x<end;x++){
    if(pixels[x*4+channel]>240&&pixels[x*4+1]<15&&pixels[x*4+2-channel]<15)return true;
   }
   return false;
  };
  assert.ok(hasMark(0,cx,0)&&hasMark(cx,2*cx,2));
 }
});

test('both Docs consoles ship full-resolution examples and expose the optional scale',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url));
 const html=read('docs.html').toString();
 for(const [prefix,h] of [['welcome',2048],['welcome-compact',768]]){
  const asset='assets/'+prefix+'-example.webp';
  assert.deepEqual(rasterDimensions(read(asset),'image/webp'),[2048,h]);
  assert.ok(html.includes('src="/'+asset+'"'));
  assert.ok(html.includes('id="'+prefix+'-expand"'));
  const select=html.split('<select id="'+prefix+'-scale">')[1].split('</select>')[0];
  assert.match(select,/value="1"/);
  assert.match(select,/value="2" selected/);
 }
 assert.ok(read('docs.js').toString().includes("u.searchParams.set('scale',scale.value)"));
});
