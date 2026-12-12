import {TEAM_STYLE,normalizeTags,normalizeDecor} from './team-card-model.js?v=5';
import {cloverFive,ornamentArt,profileFrame,effectArt} from './team-decor-art.js?v=3';
const node=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function attach(parent,url,kind,preview){
 if(typeof url!=='string'||!(new RegExp('^/api/account\\?route=team-'+kind+'&id=[a-z0-9-]{1,40}$').test(url)||preview&&(/^blob:/.test(url)||kind==='avatar'&&/^data:image\/(?:jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(url))))return;
 const img=node('img','team-card-'+kind+'-image');img.alt='';img.decoding='async';img.hidden=true;
 img.addEventListener('load',()=>{img.hidden=false;parent.dataset.image='ready'},{once:true});img.addEventListener('error',()=>img.remove(),{once:true});parent.append(img);img.src=url;
}
export function renderTeamCard(p={},options={}){
 const name=clean(p.name,48)||'Seu nickname',preview=options.preview===true,card=node('article','team-card');
 for(const [key,def] of Object.entries({accent:'violet',preset:'aurora',shape:'round',motion:'full',layout:'left',frame:'line'}))card.dataset[key]=TEAM_STYLE[key].includes(p[key])?p[key]:def;
 for(const [k,v] of Object.entries(normalizeDecor(p)))card.dataset[k]=v;
 if(preview)card.dataset.preview='true';
 const cover=node('div','team-card-cover');cover.dataset.preset=card.dataset.preset;cover.setAttribute('aria-hidden','true');
 cover.append(node('div','cover-orbit orbit-one'),node('div','cover-orbit orbit-two'),node('div','cover-texture'));attach(cover,p.cover,'cover',preview);cover.append(node('div','cover-shade'));const fx=effectArt(card.dataset.effect);if(fx)cover.append(fx);
 const body=node('div','team-card-body'),avatar=node('div','team-card-avatar',name.trim().split(/\s+/).slice(0,2).map(w=>[...w][0]||'').join('').toUpperCase());avatar.setAttribute('aria-hidden','true');attach(avatar,p.avatar,'avatar',preview);
 const portrait=node('div','team-card-portrait');portrait.append(avatar);if(card.dataset.ornament!=='none')portrait.append(ornamentArt(card.dataset.ornament));
 const identity=node('div','team-card-identity'),nameLine=node('h3','team-card-name');
 if(card.dataset.prefix==='clover5')nameLine.append(cloverFive());nameLine.append(node('span','team-name-text',name));
 identity.append(node('span','team-card-role',clean(p.role,60)||'Integrante da equipe'),nameLine);body.append(portrait,identity);
 const detail=node('div','team-card-detail'),tags=node('div','team-card-tags');
 if(p.admin===true){const admin=node('span','team-card-admin'),mark=node('span','team-card-admin-mark','◆');mark.setAttribute('aria-hidden','true');admin.append(mark,document.createTextNode('Administrador'));tags.append(admin)}
 for(const t of normalizeTags(p.tags))tags.append(node('span','team-card-tag',t));
 if(tags.childElementCount)detail.append(tags);
 if(clean(p.description,180))detail.append(node('p','team-card-description',clean(p.description,180)));
 if(clean(p.status,60))detail.append(node('p','team-card-status',clean(p.status,60)));
 card.append(cover,body);if(detail.childElementCount)card.append(detail);const border=profileFrame(card.dataset.frame);if(border)card.append(border);if(fx)activateEffect(card,preview);return card;
}

let observer;
function activateEffect(card,preview){if(card.dataset.motion==='off')return;if(preview||!('IntersectionObserver' in window)){card.dataset.play='yes';return}if(!observer)observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.dataset.play='yes';observer.unobserve(e.target)}},{threshold:.15});observer.observe(card)}
export function replayTeamEffect(card){if(!card||card.dataset.motion==='off')return;delete card.dataset.play;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(card.isConnected)card.dataset.play='yes'}))}
