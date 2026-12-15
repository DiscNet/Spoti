import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadTicket,verifyTicket} from '../lib/media-download.js';
const options={key:'fixture-secret',now:1000000};
const token=path=>new URL(path,'https://vimobr.space').searchParams.get('ticket');
test('signed download accepts only an approved provider and valid lifetime',()=>{
 const path=downloadTicket('instagram','https://scontent.cdninstagram.com/a.mp4','video','clip.mp4',options);
 const t=token(path);
 assert.equal(verifyTicket(t,'instagram',options).stem,'clip');
 assert.equal(verifyTicket(t,'youtube',options),null);
 assert.equal(verifyTicket(t,'instagram',{...options,now:2000000}),null);
 assert.equal(verifyTicket(t.slice(0,-1)+(t.endsWith('A')?'B':'A'),'instagram',options),null);
});
test('rejects arbitrary destinations, credentials, secrets and API paths',()=>{
 for(const url of ['https://127.0.0.1/a','https://api.okarunsystem.com.br.evil.test/a','https://a@api.okarunsystem.com.br/a','https://api.okarunsystem.com.br/api/dl','https://api.okarunsystem.com.br/a?apikey=x','https://api.okarunsystem.com.br/fixture-secret','http://api.okarunsystem.com.br/a'])assert.equal(downloadTicket('tiktok',url,'video','x',options),null,url);
 assert.equal(downloadTicket('tiktok','https://api.okarunsystem.com.br/files/a.mp4','html','x',options),null);
});
test('supports same-origin image, audio, video and archive attachments',()=>{
 for(const [provider,kind] of [['upscale','image'],['spotify','audio'],['spotify','archive'],['youtube','video'],['tiktok','video']]){
  const path=downloadTicket(provider,'https://api.okarunsystem.com.br/files/a',kind,'x',options);
  assert.ok(path.startsWith('/api/'));assert.equal(verifyTicket(token(path),provider,options).kind,kind);
 }
});
