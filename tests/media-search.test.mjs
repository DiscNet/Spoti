import test from 'node:test';import assert from 'node:assert/strict';import {searchEndpoint,normalizeResults} from '../api/media-search.js';
test('search uses documented paths and query parameters',()=>{const s=searchEndpoint('spotify','rock & pop','secret'),y=searchEndpoint('youtube','music','secret');assert.equal(s.pathname,'/api/spotify/search');assert.equal(s.searchParams.get('query'),'rock & pop');assert.equal(y.pathname,'/youtube/pesquisar');assert.equal(y.searchParams.get('q'),'music');assert.throws(()=>searchEndpoint('https://evil.test','music','secret'))});
test('only official links and allowed image hosts are returned',()=>{const id='0123456789abcdefghijkl',r=normalizeResults('spotify',{data:{tracks:{items:[{id,name:'Track',artists:[{name:'Artist'}],album:{images:[{url:'https://i.scdn.co/image/test'}]}},{id,name:'Duplicate'},{id:'bad',name:'Other',url:'https://evil.test/track'},{id:'1123456789abcdefghijkl',name:'Explicit',explicit:true}]}}});assert.equal(r.length,1);assert.equal(r[0].url,'https://open.spotify.com/track/'+id);assert.equal(r[0].subtitle,'Artist');assert.equal(r[0].thumbnail,'https://i.scdn.co/image/test');const y=normalizeResults('youtube',{results:[{videoId:'abcdefghijk',title:'Video',channel:{name:'Channel'},thumbnail:'https://evil.test/x'}]});assert.equal(y[0].url,'https://www.youtube.com/watch?v=abcdefghijk');assert.equal(y[0].thumbnail,'')});

test('TikTok search follows documented GET path and parameter names',()=>{
 const u=searchEndpoint('tiktok','natureza & arte','secret');
 assert.equal(u.origin,'https://api.okarunsystem.com.br');
 assert.equal(u.pathname,'/api/tiktok/search');
 assert.equal(u.searchParams.get('q'),'natureza & arte');
 assert.equal(u.searchParams.get('count'),'10');
 assert.equal(u.searchParams.get('apikey'),'secret');
 assert.equal(u.searchParams.has('query'),false);
 assert.equal(u.searchParams.has('refresh'),false);
 assert.throws(()=>searchEndpoint('tiktok',' ','secret'));
});
test('TikTok normalizes public post links and handles nested search payloads',()=>{
 const r=normalizeResults('tiktok',{data:{videos:[{aweme_id:'1234567890123456789',desc:'Landscape',author:{unique_id:'artist',nickname:'Artist'},cover:'https://p16.tiktokcdn.com/example.jpg?signature=abc'},{share_url:'https://www.tiktok.com/@artist/video/1234567890123456789',title:'duplicate'},{url:'https://evil.test/123',title:'bad'},{url:'https://www.tiktok.com/@artist/video/1234567890123456788',age_restricted:true}]}},'secret');
 assert.equal(r.length,1);assert.equal(r[0].url,'https://www.tiktok.com/@artist/video/1234567890123456789');assert.equal(r[0].subtitle,'Artist');assert.equal(r[0].thumbnail,'https://p16.tiktokcdn.com/example.jpg?signature=abc');
});
