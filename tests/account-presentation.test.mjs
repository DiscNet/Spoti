import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const version='12345678-1234-1234-1234-123456789abc/vimo-avatar-abcdefab-1234-1234-1234-123456789abc.gif';
function boot(){
 let time=100000;const values=new Map(),local=new Map(),store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
 const window={};vm.runInNewContext(read('account-presentation.js'),{window,sessionStorage:store(values),localStorage:store(local),Date:{now:()=>time}});
 return {api:window.VimoAccountPresentation,values,local,advance:n=>time+=n}
}
const identity={authenticated:true,complete:true,username:'demo',name:'Demo',shape:'round',avatarVersion:version,avatar:{type:'image/gif',base64:'R0lGODlh'}};
test('visual cache keeps a valid GIF, no tokens, and expires or invalidates on account change',()=>{
 const t=boot();t.api.save({...identity,access_token:'secret',refresh_token:'secret2'});assert.equal(t.api.read().avatarData,'data:image/gif;base64,R0lGODlh');assert.ok(![...t.values.values()].join('').includes('secret'));
 t.api.save({...identity,avatar:null});assert.equal(t.api.read().avatarData,'data:image/gif;base64,R0lGODlh');
 t.local.set('vimo.account.changed','logout:1');assert.equal(t.api.read(),null);
 t.api.save(identity);t.advance(300001);assert.equal(t.api.read(),null);
});
test('changed avatar or removed avatar never reuses an old picture',()=>{
 const t=boot();t.api.save(identity);
 t.api.save({...identity,avatarVersion:version.replace('.gif','.webp'),avatar:null});assert.equal(t.api.read().avatarData,null);
 t.api.save({...identity,avatarVersion:null,avatar:null});assert.equal(t.api.read().avatarData,null);
 t.api.save({authenticated:false});assert.equal(t.api.read(),null);
});
test('authenticated server skips unchanged avatar and overlaps independent storage queries',()=>{
 const source=read('server/account/session.js');assert.ok(source.includes('req.body?.cachedAvatarVersion===avatarVersion'));assert.ok(source.includes('if(!avatarVersion||unchanged)return null'));assert.ok(source.includes('const [rows,avatar]=await Promise.all'));assert.ok(source.includes('let u=data.user;'));assert.ok(source.includes('profileUser:profileUser(data.user)'));
});
test('cached presentation is painted first but always revalidated, profile does not wait for collection',()=>{
 const header=read('account-header.js'),lib=read('library.js');
 assert.ok(header.includes('cachedAvatarVersion=saved?.avatarData?saved.avatarVersion:undefined'));
 assert.ok(header.includes('if(r.status===401)return {authenticated:false}'));
 assert.ok(header.indexOf('const cached=cache?.read();if(cached)draw(cached);')<header.indexOf('if(!profilePage)sync(true);'));
 assert.ok(lib.indexOf("$('library').hidden=false;")<lib.indexOf('await Promise.all([media,listing]);'));
 assert.ok(lib.includes('Promise.all([loadConfig(),restoreSavedSession()])'));
 assert.ok(lib.includes('presentation()?.clear();window.dispatchEvent'));
 assert.ok(lib.includes('presentation()?.saveBlob(version,asset.blob)'));
});
