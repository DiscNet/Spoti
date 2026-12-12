import {team as fallback} from './team-credits.js?v=2';
const $=id=>document.getElementById(id);
function element(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e}
function clean(value,max){return typeof value==='string'?value.trim().slice(0,max):''}
function valid(p){return !!clean(p?.name,48)&&!!clean(p?.role,60)}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(s=>[...s][0]||'').join('').toUpperCase()||'V'}
function avatar(el,p){
 el.textContent=initials(p.name);
 // Same-origin avatar endpoint revalidates membership and consent on every request.
 if(typeof p.avatar!=='string'||!/^\/api\/account\?route=team-avatar&id=[a-z0-9-]{1,40}$/.test(p.avatar))return;
 const img=element('img');img.alt='';img.decoding='async';img.src=p.avatar;
 img.addEventListener('load',()=>{el.replaceChildren(img)},{once:true});
}
function render(team){
if(valid(team.developer)){
 const p=team.developer;
 $('team-developer-name').textContent=clean(p.name,48);
 $('team-developer-description').textContent=clean(p.description,180);
 $('team-developer-note').hidden=p.confirmed===true;
 avatar($('team-developer-avatar'),p);
}
const members=(Array.isArray(team.collaborators)?team.collaborators:[]).filter(valid);
const list=$('team-members');list.replaceChildren();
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

}
render(fallback);
(async()=>{try{const r=await fetch('/api/account?route=team',{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('unavailable');const data=await r.json();render({developer:valid(data.developer)?{...data.developer,confirmed:true}:fallback.developer,collaborators:Array.isArray(data.collaborators)?data.collaborators:[]});}catch{$('team-load-status').textContent='Perfis da equipe temporariamente indisponíveis.'}})();
