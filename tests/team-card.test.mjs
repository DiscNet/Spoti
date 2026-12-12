import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicMember} from '../server/account/team.js';
import {teamAppearance,validCoverName,normalizeTags,normalizeDecor,TEAM_CATALOG,GAME_COLLECTIONS,TEAM_STYLE} from '../team-card-model.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const id='12345678-1234-1234-1234-123456789abc',member={id:'dev',userId:id,kind:'developer',role:'Desenvolvedor principal',description:'Dev'};
const cover='vimo-cover-12345678-1234-1234-1234-123456789abc.webp';
const user={id,user_metadata:{vimo_display_name:'Demo',vimo_team_public:'yes',vimo_cover:cover,vimo_team_admin:'yes',vimo_team_tags:'Design,Administrador,Front-end,Owner',vimo_preset:'orbit',vimo_accent:'cyan',vimo_team_layout:'center'}};
test('cover consent and real admin permission required',()=>{
 const p=publicMember(member,user,'');assert.equal(p.coverName,null);assert.equal(p.admin,false);assert.equal(p.preset,'orbit');assert.equal(p.accent,'cyan');assert.equal(p.layout,'center');assert.deepEqual(p.tags,['Design','Front-end']);
 const allowed={...user,user_metadata:{...user.user_metadata,vimo_team_cover:'yes'}};
 const result=publicMember(member,allowed,id);assert.equal(result.coverName,cover);assert.equal(result.admin,true);
 assert.equal(publicMember(member,{...allowed,user_metadata:{...allowed.user_metadata,vimo_team_admin:'no'}},id).admin,false);
 const privateCard=publicMember(member,{...allowed,user_metadata:{...allowed.user_metadata,vimo_team_public:'no'}},id);assert.equal(privateCard.name,'Desenvolvedor principal');assert.equal(privateCard.avatarName,null);assert.equal(privateCard.coverName,null);assert.equal(privateCard.admin,false);
 assert.equal(publicMember(member,{...allowed,user_metadata:{...allowed.user_metadata,vimo_cover:'../private.webp'}},id).coverName,null);
});
test('style and tag schema is bounded',()=>{
 assert.equal(validCoverName('x.svg'),false);assert.equal(teamAppearance({vimo_team_layout:'bad'}).layout,'left');assert.equal(teamAppearance({vimo_team_frame:'bad'}).frame,'line');
 assert.deepEqual(normalizeTags('Design,Design,Administrador,Testes'),['Design','Testes']);assert.equal(normalizeTags('Design,Front-end,Back-end,UI/UX,Motion,Testes').length,5);
});
test('same banner styles and renderer in public team and editor',()=>{
 const profile=read('perfil.html'),home=read('home.html'),lib=read('library.js'),js=read('home.js'),api=read('server/account/team.js');
 assert.ok(profile.includes('/profile-cover.css?v=1'));assert.ok(home.includes('/profile-cover.css?v=1'));
 assert.ok(read('profile-cover.css').includes('.studio-cover,.editor-preview-cover,.team-card-cover{'));
 assert.ok(lib.includes('renderTeamCard('));assert.ok(js.includes('renderTeamCard('));
 assert.ok(profile.includes('id="team-card-editor"'));assert.ok(profile.includes('id="profile-team-visibility"'));assert.ok(profile.includes('id="profile-team-admin"'));
 assert.ok(api.includes("coverRoute=req.query?.route==='team-cover'"));assert.ok(api.includes('if(!filename)return missing()'));
 assert.ok(read('api/account.js').includes("'team-cover':team"));
});

test('catalog is bounded and all decorations persist through public member projection',()=>{
 const u={...user,user_metadata:{...user.user_metadata,vimo_team_frame:'intaglio',vimo_team_ornament:'laurel',vimo_team_effect:'petals',vimo_team_plate:'seal',vimo_team_prefix:'clover5',vimo_team_finish:'jade',vimo_team_name_font:'serif',vimo_team_intensity:'bold'}};
 const p=publicMember(member,u,'');
 for(const [k,v] of Object.entries({frame:'intaglio',ornament:'laurel',effect:'petals',plate:'seal',prefix:'clover5',finish:'jade',nameFont:'serif',intensity:'bold'}))assert.equal(p[k],v);
 assert.equal(p.admin,false);assert.equal(teamAppearance({}).prefix,'none');assert.equal(normalizeDecor({prefix:'<svg>',ornament:'admin'}).ornament,'none');assert.equal(Object.values(TEAM_CATALOG).flat().length,77);
});
test('five-leaf symbol and gallery share real vector designs',()=>{
 const art=read('team-decor-art.js'),lib=read('library.js'),card=read('team-card.js');
 assert.ok(art.includes('i<5;i++'));assert.ok(art.includes('i*72'));assert.ok(card.includes('nameLine.append(cloverFive())'));assert.ok(lib.includes('displayProfileName(name,p.team.prefix)'));assert.ok(lib.includes('vimo_team_prefix:p.team.prefix'));assert.ok(read('team-decor-gallery.js').includes('ornamentArt(v)'));assert.ok(card.includes('observer.unobserve(e.target)'));assert.ok(read('perfil.html').includes('id="team-decor-gallery"'));
});

test('new collection persists without granting administrative permission',()=>{
 const u={...user,user_metadata:{...user.user_metadata,vimo_team_frame:'grimoire',vimo_team_ornament:'shadowHalo',vimo_team_effect:'redMist',vimo_team_finish:'obsidian',vimo_team_prefix:'clover5'}};
 const p=publicMember(member,u,'');assert.equal(p.frame,'grimoire');assert.equal(p.ornament,'shadowHalo');assert.equal(p.effect,'redMist');assert.equal(p.finish,'obsidian');assert.equal(p.prefix,'clover5');assert.equal(p.admin,false);
 assert.equal(teamAppearance({vimo_team_ornament:'crystal',vimo_team_frame:'line'}).ornament,'crystal');
});
test('five solid black leaf paths and shared profile decorations',()=>{
 const a=read('team-decor-art.js'),css=read('team-card.css'),lib=read('library.js');
 assert.ok(a.includes("fill:'#080708'"));assert.ok(a.includes("'data-clover-leaf':i+1"));
 assert.ok(a.includes('shadowOrnament'));assert.ok(a.includes('shadowEffect'));assert.ok(a.includes('darkEdge'));
 assert.ok(css.includes('chapter-redMist'));assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(lib.includes('applyProfileDecor(p.team,p.motion)'));assert.ok(lib.includes('GRIMOIRE_COLLECTION'));
 assert.ok(read('perfil.html').includes('id="profile-decor-portrait"'));assert.ok(read('perfil.html').includes('id="team-grimoire-preset"'));
});

test('game collections use bounded persisted metadata and preserve authorization',()=>{
 for(const [key,look] of Object.entries(GAME_COLLECTIONS)){
  const meta={...user.user_metadata,vimo_preset:key,vimo_accent:look.accent,vimo_shape:look.shape,vimo_team_frame:look.frame,vimo_team_ornament:look.ornament,vimo_team_effect:look.effect,vimo_team_plate:look.plate,vimo_team_prefix:look.prefix,vimo_team_finish:look.finish,vimo_team_name_font:look.nameFont,vimo_team_intensity:look.intensity};
  const result=publicMember(member,{...user,user_metadata:meta},'');
  for(const [k,v] of Object.entries(look)){assert.ok(TEAM_STYLE[k].includes(v));assert.equal(result[k],v)}
  assert.equal(result.admin,false);
  assert.ok(read('perfil.html').includes('id="team-'+key+'-preset"'));
  assert.ok(read('assets/team-'+key+'.svg').includes('<svg'));
 }
 assert.ok(read('home.html').includes('/game-card-themes.css?v=1'));
 assert.ok(read('perfil.html').includes('/game-card-themes.css?v=1'));
 assert.ok(read('game-card-themes.css').includes('prefers-reduced-motion'));
});
