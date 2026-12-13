import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {parseBratQuery,layoutBrat,positionBratLine,renderBrat,graphemes,splitBratRuns,emojiAsset,licensedEmojiAsset,blurEmoji} from '../server/brat-render.js';
test('BRAT defaults, options and bounded inputs',()=>{
 assert.deepEqual(parseBratQuery({text:'  VIMO  BR  '}),{text:'vimo br',size:512,blur:1.5,background:'white'});
 assert.deepEqual(parseBratQuery({text:'ação',size:'1024',blur:'0',background:'green'}),{text:'ação',size:512,blur:1.5,background:'green'});
 for(const q of [{text:''},{text:['a','b']},{text:'a'.repeat(241)},{text:'a',background:'url(x)'}])assert.throws(()=>parseBratQuery(q));
});
test('text layout respects canvas width and height, adapts font to text',()=>{
 const measure=(s,n)=>Array.from(s).length*n*.54;
 const short=layoutBrat('hello',512,measure),long=layoutBrat('this is a much longer phrase with several lines of words',512,measure);
 assert.ok(short.font>long.font);assert.ok(long.lines.length>1);
 for(const line of long.lines)assert.ok(line.width<=long.width);
 assert.ok(long.lines.length*long.lineHeight<=512-long.margin*2);
});
test('real PNG output has fixed dimensions and contains visible ink',async()=>{
 const options=parseBratQuery({text:'vimobr design',size:'256',blur:'1.5'});
 const png=await renderBrat(options);
 assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),512);assert.equal(png.readUInt32BE(20),512);assert.ok(png.length>1000);
});
test('documentation and endpoint are published',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(read('index.html').includes('href="/docs" id="vimo-open-docs"'));
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/docs'&&r.destination==='/docs.html'));
 assert.ok(read('docs.js').includes('/api/brat'));assert.ok(read('scripts/build-site.mjs').includes("'docs.html'"));
});

test('single-word rows share the left margin without horizontal stretching, multi-word rows stay justified',()=>{
 const margin=28,width=456;
 for(const text of ['eita','bixo','sabido']){
  const words=[{text,width:text.length*40}];
  assert.deepEqual(positionBratLine({words},margin,width),[{...words[0],x:margin}]);
 }
 const words=[{text:'eita',width:100},{text:'bixo',width:110},{text:'sabido',width:160}];
 const positions=positionBratLine({words},margin,width);
 assert.equal(positions[0].x,margin);
 assert.equal(positions[2].x+positions[2].width,margin+width);
 assert.equal(positions[1].x-positions[0].x-positions[0].width,positions[2].x-positions[1].x-positions[1].width);
});

test('size and blur cannot override the fixed render settings',async()=>{
 const opts=parseBratQuery({text:'eita bixo sabido'});
 const original=await renderBrat(opts),override=await renderBrat({...opts,size:256,blur:0});
 assert.deepEqual(override,original);
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.ok(!read('docs.html').includes('id="brat-size"'));assert.ok(!read('docs.html').includes('id="brat-blur"'));
 assert.ok(!read('docs.js').includes("searchParams.set('size'"));assert.ok(!read('docs.js').includes("searchParams.set('blur'"));
});

test('emoji graphemes resolve to local assets including ZWJ, flags and skin tones',()=>{
 for(const emoji of ['😂','🔥','❤️','❤','🇧🇷','👍🏽','👩‍💻','1️⃣']){
  assert.equal(graphemes(emoji).length,1);
  assert.ok(emojiAsset(emoji),emoji);
  assert.equal(splitBratRuns('oi'+emoji+'abc').length,3);
 }
 assert.equal(emojiAsset('a'),null);assert.equal(emojiAsset('1'),null);assert.equal(emojiAsset('❤︎'),null);
});
test('emoji PNG preserves color on white and black backgrounds',async()=>{
 for(const background of ['white','black']){
  const png=await renderBrat(parseBratQuery({text:'😂',background}));
  const canvas=createCanvas(512,512),ctx=canvas.getContext('2d');
  ctx.drawImage(await loadImage(png),0,0);
  const pixels=ctx.getImageData(0,0,512,512).data;
  let colored=0;for(let i=0;i<pixels.length;i+=4)if(Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2])>30)colored++;
  assert.ok(colored>1000,'emoji must not be monochrome or missing');
 }
});

test('BRAT resolves the reference expressions to the bundled Apple image set',async()=>{
 for(const emoji of ['😡','🥵','😞','😠','😊']){
  const asset=emojiAsset(emoji);assert.ok(asset,emoji);
  assert.match(asset,/emoji-datasource-apple[\\/]img[\\/]apple[\\/]64[\\/]/);
 }
 assert.ok(!readFileSync(new URL('../server/brat-render.js',import.meta.url),'utf8').includes('createShadedFace'));
 const png=await renderBrat(parseBratQuery({text:'okarun api 😡🥵😞'}));
 const canvas=createCanvas(512,512),ctx=canvas.getContext('2d');ctx.drawImage(await loadImage(png),0,0);
 const pixels=ctx.getImageData(0,0,512,512).data;let colored=0;
 for(let i=0;i<pixels.length;i+=4)if(pixels[i]>pixels[i+2]+45&&pixels[i]>pixels[i+1]+15)colored++;
 assert.ok(colored>100,'enraged faces retain their colors');
});

test('licensed source uses exact Unicode keys and never silently substitutes missing original assets',async()=>{
 assert.equal(licensedEmojiAsset('😡'),'licensed:1f621');assert.equal(licensedEmojiAsset('👩‍💻'),'licensed:1f469-200d-1f4bb');assert.equal(licensedEmojiAsset('❤️'),'licensed:2764');
 const original=createCanvas(64,64),ctx=original.getContext('2d');ctx.fillStyle='#ff6600';ctx.fillRect(0,0,64,64);
 let requested;
 const output=await renderBrat(parseBratQuery({text:'sei la 😡😡😡'}),{licensedSource:{async load(keys){requested=keys;return new Map([['licensed:1f621',original]])}}});
 assert.deepEqual(requested,['1f621']);assert.equal(output.readUInt32BE(16),512);
 await assert.rejects(renderBrat(parseBratQuery({text:'😡'}),{licensedSource:{async load(){return new Map()}}}),{name:'LicensedEmojiUnavailable'});
});

test('emoji blur softens edges while preserving color and transparent surroundings',()=>{
 const size=15,pixels=new Uint8ClampedArray(size*size*4);
 for(let y=5;y<10;y++)for(let x=5;x<10;x++){const i=(y*size+x)*4;pixels.set([255,100,0,255],i)}
 blurEmoji(pixels,size,1);
 const edge=(7*size+4)*4,center=(7*size+7)*4;
 assert.ok(pixels[edge+3]>0&&pixels[edge+3]<255);
 assert.ok(pixels[center]>240&&pixels[center+1]>85&&pixels[center+1]<115);
 assert.equal(pixels[3],0);
});
test('rendered licensed emoji has softened pixels outside the original solid rectangle',async()=>{
 const asset=createCanvas(64,64),ctx=asset.getContext('2d');ctx.fillStyle='#ff6600';ctx.fillRect(0,0,64,64);
 const png=await renderBrat(parseBratQuery({text:'😡'}),{licensedSource:{async load(){return new Map([['licensed:1f621',asset]])}}});
 const out=createCanvas(512,512),g=out.getContext('2d');g.drawImage(await loadImage(png),0,0);
 const row=g.getImageData(0,256,512,1).data;let transitions=0;
 for(let x=0;x<512;x++){const i=x*4;if(row[i]>245&&row[i+1]>115&&row[i+1]<245&&row[i+2]>20&&row[i+2]<240)transitions++}
 assert.ok(transitions>=2,'emoji edges must be softly blended into the background');
});

test('Docs starts with a collapsed searchable catalogue and retains the BRAT console',()=>{
 const html=readFileSync(new URL('../docs.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../docs.js',import.meta.url),'utf8');
 assert.match(html,/<details class="docs-route" id="brat" data-route="[^"]+">/);
 assert.match(html,/<summary class="docs-route-summary">[\s\S]*?<\/summary>[\s\S]*?id="brat-form"[\s\S]*?id="brat-preview"[\s\S]*?Parâmetros da rota[\s\S]*?<\/details>/);
 assert.ok(html.includes('id="docs-search"'));
 assert.ok(js.includes('other.open=false'));assert.ok(js.includes('target.open=true'));
});
