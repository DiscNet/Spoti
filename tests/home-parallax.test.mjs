import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('parallax runs only on the home page, with independent depth and system pause',()=>{
  assert.match(read('home.html'),/home-parallax\.js\?v=1/);
  assert.doesNotMatch(read('index.html'),/home-parallax\.js/);
  const js=read('home-parallax.js');
  const current=new Map(), handlers={}, rootAttrs=new Set();
  let scrollY=0, next=0, callback, reduced=false;
  const make=()=>{const el={setAttribute(){},closest:()=>hero};el.style={setProperty(_,v){current.set(el,v)},removeProperty(){current.delete(el)}};return el};
  const hero={getBoundingClientRect:()=>({top:80-scrollY,height:900,width:1000,left:0}),querySelector:()=>null,addEventListener(){}};
  const bg=make(),eclipse=make(),intro=make();
  const map={'.home-fluted-lights':[bg],'.home-eclipse':[eclipse],'.home-intro':[intro]};
  const media={get matches(){return reduced},addEventListener(_,f){this.change=f}};
  const window={get scrollY(){return scrollY},addEventListener(n,f){handlers[n]=f}};
  runInNewContext(js,{
    document:{documentElement:{toggleAttribute(n,v){v?rootAttrs.add(n):rootAttrs.delete(n)}},querySelector:s=>s==='.home-hero-shell'?hero:null,querySelectorAll:s=>map[s]||[],addEventListener(){},hidden:false},
    window,innerHeight:800,matchMedia:s=>s.includes('reduced-motion')?media:{matches:false,addEventListener(){}},
    requestAnimationFrame:f=>{callback=f;return ++next},cancelAnimationFrame(){callback=null}
  });
  callback(); scrollY=380; handlers.scroll(); callback();
  const y=el=>parseFloat(current.get(el).split(' ')[1]);
  assert.equal(y(bg),210);assert.equal(y(eclipse),111);assert.equal(y(intro),-36);
  reduced=true;media.change();assert.equal(current.size,0);assert.ok(!rootAttrs.has('data-vp-active'));
  reduced=false;media.change();callback();assert.equal(y(bg),210);
});
