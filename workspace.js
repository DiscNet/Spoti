import {detectPlatform,platforms} from './workspace-routing.js';
const el=id=>document.getElementById(id),site=el('site-content'),main=el('universal-download'),form=el('universal-form'),input=el('universal-url'),submit=el('universal-submit'),status=el('universal-status');
const nav=window.SpotiNavigation;
const buttons=[...document.querySelectorAll('[data-platform]')];
let switching=false;
const art=site.querySelector('#panel-spotify .art');
if(art){main.after(art);art.hidden=true;}
const get=id=>platforms[id];
function report(text='',error=false){status.textContent=text;status.dataset.error=String(error);input.setAttribute('aria-invalid',String(error))}
function sync(){
 const id=nav.current(),p=get(id),active=!!p;
 site.dataset.workspace=active?'downloads':id==='local-audio'?'audio':id.startsWith('image-')?'image':'video';
 main.hidden=!active;if(art)art.hidden=!active;
 for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.platform===id));
 if(active){submit.disabled=el(p.submit).disabled;submit.textContent=submit.disabled?'Preparando…':'Preparar';if(!switching&&document.activeElement!==input)input.value=el(p.input).value||'';}
}
if(site&&nav&&form){
 for(const p of Object.values(platforms)){
  new MutationObserver(sync).observe(el(p.submit),{attributes:true,attributeFilter:['disabled']});
  el(p.form).addEventListener('submit',()=>{if(nav.current()===p.id)input.value=el(p.input).value;queueMicrotask(sync)},true);
 }
 document.addEventListener('spoti:tool',sync);
 for(const button of buttons)button.addEventListener('click',()=>{report();nav.open(button.dataset.platform);input.focus()});
 input.addEventListener('input',()=>{const p=detectPlatform(input.value);report(p?'Plataforma: '+platforms[p].label:'')});
 form.addEventListener('submit',event=>{
  event.preventDefault();const value=input.value.trim(),id=detectPlatform(value);
  if(!id){report('Cole um link HTTPS do Spotify, YouTube, Instagram ou TikTok.',true);input.focus();return}
  const p=get(id),target=el(p.input),legacy=el(p.form),action=el(p.submit);
  if(action.disabled){report('Esta preparação ainda está em andamento.');return}
  switching=true;try{nav.open(id);target.value=value;target.dispatchEvent(new Event('input',{bubbles:true}));if(!target.checkValidity()){report('Verifique o endereço informado.',true);input.focus();return}report();legacy.requestSubmit();}finally{switching=false;sync()}
 });
 el('universal-paste').addEventListener('click',async()=>{try{const text=(await navigator.clipboard.readText()).trim();if(!text||text.length>2048){report('A área de transferência não contém um link válido.',true);return}input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));}catch{report('Cole o link diretamente no campo.')}input.focus()});
 site.classList.add('workspace-ready');sync();
}
const lab=el('lab-form'),imagePanel=el('panel-image-lab');
const sections=[...lab.querySelectorAll(':scope > details')], tabs=[...lab.querySelectorAll('[data-inspector]')];
const optical=/(?:bloom|soft(?:ness)?|glow|fringe|vignette|grain(?:-size)?|scan|ambient|feather)(?:$|-)/;
const tonal=/(?:palette|color|ink|paper|green|cyan|warm|coral|dark|bg|shadow|mid|light|gain|cutoff|threshold|blackpoint|midpoint|whitepoint|contrast|brightness|gamma|invert|off)(?:$|-)/;
for(const node of sections[0].querySelectorAll('.lab-range,.lab-select,.lab-check,.lab-colors')){
 const ids=[...node.querySelectorAll('input:not([data-lab-number]),select')].map(x=>x.id);
 node.dataset.inspectorField=ids.some(x=>optical.test(x))?'optics':ids.some(x=>tonal.test(x))?'color':'style';
}
function inspector(mode){
 lab.dataset.inspectorPane=mode;for(const t of tabs)t.setAttribute('aria-pressed',String(t.dataset.inspector===mode));
 if(mode!=='style')sections[0].open=true;
 if(mode==='color')for(const s of sections.slice(1))s.open=true;
 const visible=[...sections[0].querySelectorAll('[data-inspector-field=optics]')].some(n=>!n.closest('[hidden]'));
 el('lab-optics-empty').hidden=mode!=='optics'||visible;
}
for(const t of tabs)t.addEventListener('click',()=>inspector(t.dataset.inspector));
document.addEventListener('spoti:inspector',()=>{if(lab.dataset.inspectorPane==='optics')inspector('optics')});
inspector('style');
for(const b of document.querySelectorAll('[data-start-image]'))b.addEventListener('click',()=>{
 const effect=b.dataset.startImage;for(const p of document.querySelectorAll('[data-start-image][aria-pressed]'))p.setAttribute('aria-pressed',String(p===b));
 lab.querySelector('[data-lab-effect="'+effect+'"]').click();
 if(effect==='pixelgradient'){const source=el('lab-pg-source');source.value='procedural';source.dispatchEvent(new Event('input',{bubbles:true}));}
});
for(const b of document.querySelectorAll('[data-start-video]'))b.addEventListener('click',()=>{
 for(const p of document.querySelectorAll('[data-start-video]'))p.setAttribute('aria-pressed',String(p===b));
 el('vl-reset').click();
 if(b.dataset.startVideo==='ascii')el('vl-ascii-preset').click();
 if(b.dataset.startVideo==='motion'){const r=el('panel-video-lab').querySelector('[name=vl-blur][value=motion]');r.checked=true;r.dispatchEvent(new Event('input',{bubbles:true}));}
});
