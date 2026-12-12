import {TEAM_CATALOG,TEAM_DECOR_DEFAULTS} from './team-card-model.js?v=5';
import {cloverFive,ornamentArt,frameCorner,effectArt,profileFrame} from './team-decor-art.js?v=3';
const labels={frame:'Molduras',ornament:'Decoração do avatar',effect:'Efeitos de entrada',plate:'Placa do nickname',prefix:'Prefixo',finish:'Material',nameFont:'Tipografia',intensity:'Intensidade'};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function sample(key,v){
 const p=el('span','team-swatch-preview');p.setAttribute('aria-hidden','true');
 if(v==='none'||v==='plain'){p.append(el('span','swatch-off','∅'));return p}
 if(key==='ornament')p.append(el('span','swatch-portrait','V'),ornamentArt(v));
 else if(key==='frame'){if(v==='line'||v==='glass')p.append(el('span','swatch-plate','V'));else {const miniature=el('span','swatch-frame-scene');miniature.dataset.frame=v;const layer=profileFrame(v);if(layer)miniature.append(layer);else miniature.append(frameCorner(v));p.append(miniature)}}
 else if(key==='effect'){const fx=effectArt(v);if(fx)p.append(fx)}
 else if(key==='prefix')p.append(cloverFive());
 else if(key==='finish'||key==='intensity')p.append(el('span','swatch-tone'));
 else if(key==='nameFont')p.append(el('span','swatch-type','Vimo'));
 else p.append(el('span','swatch-plate','Vimo'));
 return p;
}
export function mountDecorGallery(host,onChange){
 if(!host)return;
 for(const [key,items] of Object.entries(TEAM_CATALOG)){
  const d=el('details','team-collection-group'),h=el('summary','',labels[key]),label=el('small','team-choice-label'),grid=el('div','team-swatch-grid');label.dataset.choiceLabel=key;h.append(label);d.append(h,grid);if(key==='frame')d.open=true;
  for(const [value,name] of items){const tile=el('label','team-swatch'),input=el('input');tile.dataset.choice=value;if(key==='finish')tile.dataset.finish=value;input.type='radio';input.name='team-decor-'+key;input.value=value;input.dataset.teamDecor=key;input.setAttribute('aria-label',name);tile.append(input,sample(key,value),el('span','team-swatch-name',name));grid.append(tile);input.addEventListener('change',()=>{if(input.checked){label.textContent=name;onChange()}})}
  host.append(d);
 }
}
export function readDecorGallery(host){return Object.fromEntries(Object.keys(TEAM_CATALOG).map(key=>[key,host?.querySelector('input[data-team-decor="'+key+'"]:checked')?.value||(key==='frame'?'line':TEAM_DECOR_DEFAULTS[key])]))}
export function setDecorGallery(host,values){if(!host)return;for(const [key,items] of Object.entries(TEAM_CATALOG)){const v=items.some(x=>x[0]===values[key])?values[key]:key==='frame'?'line':TEAM_DECOR_DEFAULTS[key];for(const i of host.querySelectorAll('input[data-team-decor="'+key+'"]'))i.checked=i.value===v;host.querySelector('[data-choice-label="'+key+'"]').textContent=items.find(x=>x[0]===v)?.[1]||''}}
