import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('the shared visual layer loads once in every site entry point',()=>{
  for(const name of ['home','index','login','perfil','admin','docs','api-dashboard','upload','termos','privacidade','404','android','community','group-chat']){
    const html=read(name+'.html');
    for(const asset of ['vimo-identity.css','vimo-feedback.js','vimo-parallax.js']){
      assert.equal(html.split('/'+asset+'?v=').length,2,name+' / '+asset);
    }
    assert.doesNotMatch(html,/InstrumentSerif|home-parallax\.js/i);
  }
  const css=read('vimo-identity.css');
  for (const name of ['dm-sans','space-grotesk']) {
    assert.ok(css.includes('/assets/fonts/'+name+'.woff2'));
    assert.equal(read('assets/fonts/'+name+'.woff2').slice(0,4),'wOF2');
  }
});
test('opposing layers retain independent depth and reset for system and manual pause',()=>{
  const js=read('vimo-parallax.js');
  const root={dataset:{},toggleAttribute(n,v){v?rootAttrs.add(n):rootAttrs.delete(n)}};
  const current=new Map(), handlers={}, rootAttrs=new Set();
  let scrollY=0, next=0, callback, reduced=false;
  const make=()=>{const el={setAttribute(){},closest:()=>hero};el.style={setProperty(_,v){current.set(el,v)},removeProperty(){current.delete(el)}};return el};
  const hero={getBoundingClientRect:()=>({top:80-scrollY,height:900,width:1000,left:0}),querySelector:()=>null,addEventListener(){}};
  const bg=make(),eclipse=make(),intro=make();
  const map={'.home-fluted-lights':[bg],'.home-eclipse':[eclipse],'.home-intro':[intro]};
  const media={get matches(){return reduced},addEventListener(_,f){this.change=f}};
  const window={get scrollY(){return scrollY},addEventListener(n,f){handlers[n]=f}};
  runInNewContext(js,{
    document:{documentElement:root,querySelector:s=>s==='.home-hero-shell'?hero:null,querySelectorAll:s=>map[s]||[],addEventListener(n,f){handlers[n]=f},hidden:false},
    MutationObserver:class{observe(){}},window,innerWidth:1000,innerHeight:800,matchMedia:s=>s.includes('reduced-motion')?media:{matches:false,addEventListener(){}},
    requestAnimationFrame:f=>{callback=f;return ++next},cancelAnimationFrame(){callback=null}
  });
  callback(); scrollY=380; handlers.scroll(); callback();
  const y=el=>parseFloat(current.get(el).split(' ')[1]);
  assert.equal(y(bg),210);assert.equal(y(eclipse),111);assert.equal(y(intro),-36);
  assert.ok(parseFloat(current.get(bg))>0);
  assert.ok(parseFloat(current.get(eclipse))<0);
  root.dataset.motion='paused';handlers['spoti:motion']();
  assert.equal(current.size,0);assert.ok(!rootAttrs.has('data-vp-active'));
  root.dataset.motion='playing';handlers['spoti:motion']();callback();
  assert.equal(y(bg),210);
  reduced=true;media.change();assert.equal(current.size,0);assert.ok(!rootAttrs.has('data-vp-active'));
  reduced=false;media.change();callback();assert.equal(y(bg),210);
});

test('proximity works before hover, respects disabled controls and clears on scroll and touch',()=>{
  const handlers={}, properties=new Map(), attrs=new Set();
  let callback, disabled=false;
  const button={
    closest:()=>disabled?button:null,
    getBoundingClientRect:()=>({left:50,top:0,right:140,bottom:44}),
    style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)},
    setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k)
  };
  const events={addEventListener(n,f){handlers[n]=f}};
  runInNewContext(read('vimo-feedback.js'),{
    window:events,document:{...events,elementFromPoint(x,y){
      return x>=50&&x<140&&y>=0&&y<44?{closest:()=>button}:null;
    }},
    matchMedia:()=>({matches:true,addEventListener(){}}),
    requestAnimationFrame(f){callback=f;return 1},cancelAnimationFrame(){callback=null}
  });
  function move(x){handlers.pointermove({pointerType:'mouse',clientX:x,clientY:15});callback()}
  move(16);assert.equal(attrs.size,0);
  move(37);assert.ok(attrs.has('data-vimo-near'));assert.equal(+properties.get('--near-strength'),.5);
  move(55);assert.equal(+properties.get('--near-strength'),1);
  handlers.scroll();assert.equal(attrs.size,0);assert.equal(properties.size,0);
  disabled=true;move(55);assert.equal(attrs.size,0);
  disabled=false;move(46);handlers.pointermove({pointerType:'touch'});
  assert.equal(attrs.size,0);
  handlers.pointerdown({pointerType:'touch',isPrimary:true,target:{closest:()=>button}});
  assert.ok(attrs.has('data-vimo-pressed'));
  handlers.pointerup();
  assert.equal(attrs.size,0);
  handlers.pointerdown({pointerType:'touch',isPrimary:true,target:{closest:()=>button}});
  handlers.pointercancel();
  assert.equal(attrs.size,0);
});
