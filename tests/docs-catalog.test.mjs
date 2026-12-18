import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('docs.html');
const js=read('docs.js');
const matches=[...html.matchAll(/<details class="docs-route" id="([^"]+)" data-route="([^"]+)"/g)];

test('catalogue markup is coherent and all JSON consoles share accessible output',()=>{
 assert.equal(matches.length,18);
 assert.match(html,new RegExp('id="docs-route-count">'+matches.length+' rotas disponíveis'));
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const [,id] of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g))assert.ok(ids.includes(id),id);
 for(const action of ['search','dl','play']){
  assert.ok(html.includes('for="spotify-'+action+'-url"'));
  assert.ok(html.includes('class="docs-json-output" tabindex="0" aria-label="Resposta JSON"><code id="spotify-'+action+'-result"'));
 }
});

test('catalogue filters multiple words and accents, counts visible routes and restores direct links',()=>{
 const handlers={};
 const search={value:'',addEventListener:(event,fn)=>handlers[event]=fn};
 const counter={textContent:''},empty={hidden:true};
 const routes=matches.map(([,id,data])=>({id,dataset:{route:data},hidden:false,open:false,querySelector:()=>({textContent:id}),addEventListener(){}}));
 const categories=[routes.slice(0,14),routes.slice(14)].map(items=>{
  const number={textContent:''};
  return {hidden:false,number,querySelectorAll:()=>items,querySelector:()=>number};
 });
 const catalog={querySelectorAll:selector=>selector==='details.docs-route'?routes:categories};
 const nodes={'docs-catalog':catalog,'docs-search':search,'docs-route-count':counter,'docs-no-routes':empty};
 const location={hash:''};
 const block=js.slice(js.indexOf('const catalog='),js.indexOf('function mountSpotifyConsole'));
 runInNewContext(block,{document:{getElementById:id=>nodes[id]},window:{addEventListener:(event,fn)=>handlers[event]=fn},location});
 assert.equal(counter.textContent,'18 rotas disponíveis');
 search.value='animacao brat';handlers.input();
 assert.deepEqual(routes.filter(route=>!route.hidden).map(route=>route.id),['brat-gif']);
 assert.equal(counter.textContent,'1 rota disponível');
 assert.equal(categories[0].hidden,true);
 search.value='sem correspondência';handlers.input();assert.equal(empty.hidden,false);
 location.hash='#welcome';handlers.hashchange();
 assert.equal(search.value,'');assert.equal(routes.find(route=>route.id==='welcome').open,true);
 assert.equal(counter.textContent,'18 rotas disponíveis');
});
