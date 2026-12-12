import {TEAM_STYLE,normalizeTags} from './team-card-model.js?v=1';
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
 if(preview)card.dataset.preview='true';
 const cover=node('div','team-card-cover');cover.dataset.preset=card.dataset.preset;cover.setAttribute('aria-hidden','true');
 cover.append(node('div','cover-orbit orbit-one'),node('div','cover-orbit orbit-two'),node('div','cover-texture'));attach(cover,p.cover,'cover',preview);cover.append(node('div','cover-shade'));
 const body=node('div','team-card-body'),avatar=node('div','team-card-avatar',name.trim().split(/\s+/).slice(0,2).map(w=>[...w][0]||'').join('').toUpperCase());avatar.setAttribute('aria-hidden','true');attach(avatar,p.avatar,'avatar',preview);
 const identity=node('div','team-card-identity');identity.append(node('span','team-card-role',clean(p.role,60)||'Integrante da equipe'),node('h3','team-card-name',name));body.append(avatar,identity);
 const detail=node('div','team-card-detail'),tags=node('div','team-card-tags');
 if(p.admin===true){const admin=node('span','team-card-admin'),mark=node('span','team-card-admin-mark','◆');mark.setAttribute('aria-hidden','true');admin.append(mark,document.createTextNode('Administrador'));tags.append(admin)}
 for(const t of normalizeTags(p.tags))tags.append(node('span','team-card-tag',t));
 if(tags.childElementCount)detail.append(tags);
 if(clean(p.description,180))detail.append(node('p','team-card-description',clean(p.description,180)));
 if(clean(p.status,60))detail.append(node('p','team-card-status',clean(p.status,60)));
 card.append(cover,body);if(detail.childElementCount)card.append(detail);return card;
}
