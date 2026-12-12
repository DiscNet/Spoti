import {team} from './team-credits.js?v=1';
const $=id=>document.getElementById(id);
function element(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e}
function clean(value,max){return typeof value==='string'?value.trim().slice(0,max):''}
function valid(p){return !!clean(p?.name,48)&&!!clean(p?.role,60)}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(s=>[...s][0]||'').join('').toUpperCase()||'V'}
function avatar(el,p){
 el.textContent=initials(p.name);
 // Only curated local public assets; no private storage URLs, external trackers or data URIs.
 if(typeof p.avatar!=='string'||!/^\/assets\/team\/[a-zA-Z0-9_-]+\.(?:webp|jpg|jpeg|png|gif)$/.test(p.avatar))return;
 const img=element('img');img.alt='';img.decoding='async';img.src=p.avatar;
 img.addEventListener('load',()=>{el.replaceChildren(img)},{once:true});
}
if(valid(team.developer)){
 const p=team.developer;
 $('team-developer-name').textContent=clean(p.name,48);
 $('team-developer-description').textContent=clean(p.description,180);
 $('team-developer-note').hidden=p.confirmed===true;
 avatar($('team-developer-avatar'),p);
}
const members=(Array.isArray(team.collaborators)?team.collaborators:[]).filter(valid);
const list=$('team-members');
for(const p of members){
 const article=element('article','team-member'),picture=element('div','team-avatar'),info=element('div','team-person');
 picture.setAttribute('aria-hidden','true');avatar(picture,p);
 info.append(element('strong','',clean(p.name,48)),element('small','',clean(p.role,60)));
 if(clean(p.description,160))info.append(element('p','',clean(p.description,160)));
 article.append(picture,info);list.append(article);
}
$('team-empty').hidden=members.length>0;
$('team-count').hidden=!members.length;
$('team-count').textContent=members.length+' '+(members.length===1?'pessoa':'pessoas');
