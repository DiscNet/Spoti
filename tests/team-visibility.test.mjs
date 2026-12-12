import test from 'node:test';
import assert from 'node:assert/strict';
import {teamVisibility,teamVisibilityFlags} from '../team-card-model.js';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('new profiles sync display data by default on ordinary profile save',()=>{
 assert.equal(teamVisibility({}),'full');
 assert.deepEqual(teamVisibilityFlags('full'),{teamPublic:true,teamAvatar:true,showCover:true});
});
test('existing private data and previously saved granular choices stay private',()=>{
 assert.equal(teamVisibility({vimo_display_name:'Existing'}),'role');
 assert.equal(teamVisibility({vimo_avatar:'existing.gif'}),'role');
 assert.equal(teamVisibility({vimo_team_public:'no',vimo_team_avatar:'yes',vimo_team_cover:'yes'}),'role');
 assert.equal(teamVisibility({vimo_team_public:'yes',vimo_team_avatar:'yes',vimo_team_cover:'no'}),'avatar');
 assert.equal(teamVisibility({vimo_team_public:'yes',vimo_team_avatar:'no',vimo_team_cover:'yes'}),'cover');
 assert.equal(teamVisibility({vimo_team_public:'yes',vimo_team_avatar:'no',vimo_team_cover:'no'}),'name');
 assert.deepEqual(teamVisibilityFlags('role'),{teamPublic:false,teamAvatar:false,showCover:false});
});
test('single visibility preference and normal save instead of separate authorization boxes',()=>{
 const h=read('perfil.html'),lib=read('library.js');
 assert.ok(h.includes('id="profile-team-visibility"'));
 for(const k of ['public','avatar','cover'])assert.ok(!h.includes('id="profile-team-'+k+'"'));
 assert.ok(lib.includes("teamVisibilityFlags($('profile-team-visibility').value)"));
 assert.ok(lib.includes("vimo_team_public:p.teamPublic?'yes':'no'"));
 assert.ok(h.includes('id="save-profile" type="submit"'));
});

test('public card has a single explicit save while ordinary saves retain visibility',()=>{
 const h=read('perfil.html'),lib=read('library.js');
 assert.ok(h.includes('id="save-team-public"'));
 assert.ok(h.includes('<details class="team-privacy-options">'));
 assert.ok(lib.includes("on('save-team-public','click'"));
 assert.ok(lib.includes("if(!form.reportValidity())return;"));
 assert.ok(lib.includes("$('profile-team-visibility').value='full';"));
 assert.ok(lib.includes("form.requestSubmit($('save-profile'))"));
 assert.ok(lib.includes("$('profile-team-visibility').value=p.teamVisibility;"));
});
