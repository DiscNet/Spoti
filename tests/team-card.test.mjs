import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicMember} from '../server/account/team.js';
import {teamAppearance,validCoverName,normalizeTags} from '../team-card-model.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const id='12345678-1234-1234-1234-123456789abc',member={id:'dev',userId:id,kind:'developer',role:'Desenvolvedor principal',description:'Dev'};
const cover='vimo-cover-12345678-1234-1234-1234-123456789abc.webp';
const user={id,user_metadata:{vimo_display_name:'Demo',vimo_team_public:'yes',vimo_cover:cover,vimo_team_admin:'yes',vimo_team_tags:'Design,Administrador,Front-end,Owner',vimo_preset:'orbit',vimo_accent:'cyan',vimo_team_layout:'center'}};
test('cover consent and real admin permission required',()=>{
 const p=publicMember(member,user,'');assert.equal(p.coverName,null);assert.equal(p.admin,false);assert.equal(p.preset,'orbit');assert.equal(p.accent,'cyan');assert.equal(p.layout,'center');assert.deepEqual(p.tags,['Design','Front-end']);
 const allowed={...user,user_metadata:{...user.user_metadata,vimo_team_cover:'yes'}};
 const result=publicMember(member,allowed,id);assert.equal(result.coverName,cover);assert.equal(result.admin,true);
 assert.equal(publicMember(member,{...allowed,user_metadata:{...allowed.user_metadata,vimo_team_admin:'no'}},id).admin,false);
 assert.equal(publicMember(member,{...allowed,user_metadata:{...allowed.user_metadata,vimo_team_public:'no'}},id),null);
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
 assert.ok(profile.includes('id="team-card-editor"'));assert.ok(profile.includes('id="profile-team-cover"'));assert.ok(profile.includes('id="profile-team-admin"'));
 assert.ok(api.includes("coverRoute=req.query?.route==='team-cover'"));assert.ok(api.includes('if(!filename)return missing()'));
 assert.ok(read('api/account.js').includes("'team-cover':team"));
});
