import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseBratQuery,layoutBrat,positionBratLine,renderBrat} from '../server/brat-render.js';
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
