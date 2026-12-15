import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyInput} from '../media-prepare-source.js';
import {readFileSync} from 'node:fs';
test('one TikTok field distinguishes queries from valid public links',()=>{
 assert.deepEqual(classifyInput('tiktok','natureza'),{kind:'term',value:'natureza'});
 assert.deepEqual(classifyInput('tiktok','vt.tiktok.com/ZSabc/?x=y'),{kind:'link',value:'https://vt.tiktok.com/ZSabc/'});
 assert.equal(classifyInput('tiktok','https://www.tiktok.com/@art/video/1234567890123456789').kind,'link');
 assert.equal(classifyInput('tiktok','https://example.org/video').kind,'invalid');
});
test('search results are wired to the existing preparation flow',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('index.html'),/id="tiktok-url" type="text"/);
 assert.match(read('index.html'),/id="tiktok-search-results"/);
 assert.match(read('media-search.js'),/\['spotify','youtube','tiktok'\]/);
 assert.match(read('download-other.js'),/form.addEventListener\('vimo:prepare'/);
});
