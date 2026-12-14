import {team as fallback} from './team-credits.js?v=2';
import {renderTeamCard} from './team-card.js?v=4';
const $=id=>document.getElementById(id),valid=p=>typeof p?.name==='string'&&p.name.trim()&&typeof p.role==='string'&&p.role.trim();
function render(team){
 $('team-developer-card').replaceChildren(renderTeamCard(valid(team.developer)?team.developer:fallback.developer));
 const members=(Array.isArray(team.collaborators)?team.collaborators:[]).filter(valid);
 $('team-members').replaceChildren(...members.map(p=>renderTeamCard(p)));
 $('team-empty').hidden=members.length>0;$('team-count').hidden=!members.length;$('team-count').textContent=members.length+' '+(members.length===1?'pessoa':'pessoas');
}
render(fallback);
(async()=>{try{const r=await fetch('/api/account?route=team',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('unavailable');render(await r.json())}catch{$('team-load-status').textContent='Perfis da equipe temporariamente indisponíveis.'}})();

// The plain links remain available if this module is blocked or still loading.
const menu = document.querySelector('.home-menu');
const nav = $('home-nav');
const mobile = matchMedia('(max-width: 900px)');
const expanded = () => menu.getAttribute('aria-expanded') === 'true';
const closeMenu = () => menu.setAttribute('aria-expanded', 'false');

menu.hidden = false;
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(!expanded()));
});
nav.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && expanded()) {
    closeMenu();
    menu.focus();
  }
});
function dismissOutside(event) {
  if (expanded() && !menu.contains(event.target) && !nav.contains(event.target)) closeMenu();
}
document.addEventListener('focusin', dismissOutside);
document.addEventListener('pointerdown', dismissOutside);
mobile.addEventListener('change', closeMenu);

/* Keep the mobile browser chrome consistent with the landing's neutral base.
   Do not mutate stored theme/accent preferences or shared appearance code. */
function syncHomeChrome(){
 const theme=document.documentElement.dataset.vimoTheme;
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=theme==='light'?'#ffffff':'#000000';
}
document.addEventListener('vimo:theme',syncHomeChrome);
document.addEventListener('DOMContentLoaded',syncHomeChrome,{once:true});
syncHomeChrome();
