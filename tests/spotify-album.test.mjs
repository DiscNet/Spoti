import test from 'node:test';
import assert from 'node:assert/strict';
import {spotifyContent,albumEndpoint,normalizeAlbum} from '../lib/spotify-album.js';
const album='https://open.spotify.com/album/0123456789abcdefghijkl',track='https://open.spotify.com/track/1123456789abcdefghijkl',key='test-secret';
test('album endpoint uses only canonical official URLs',()=>{
 assert.equal(albumEndpoint(album+'?si=abc',key).pathname,'/api/dl/spotify/album');
 assert.equal(albumEndpoint(album,key).searchParams.get('url'),album);
 assert.equal(spotifyContent('https://evil.test/album/0123456789abcdefghijkl'),null);
 assert.throws(()=>albumEndpoint(track,key));
});
test('normalizes nested album tracks and archive without secret exposure',()=>{
 const result=normalizeAlbum({resultado:{name:'Demo album',artists:[{name:'Demo artist'}],tracks:{items:[{name:'Demo song',external_urls:{spotify:track},duration_ms:180000},{name:'duplicate',url:track},{name:'explicit',id:'2123456789abcdefghijkl',explicit:true}]},zip_url:'https://example.org/album.zip'}},key,album);
 assert.equal(result.title,'Demo album');assert.equal(result.tracks.length,1);assert.equal(result.tracks[0].url,track);assert.equal(result.tracks[0].durationLabel,'3:00');assert.equal(result.archive,'https://example.org/album.zip');
});
test('rejects unknown response, credential-bearing URLs and arbitrary download links',()=>{
 assert.equal(normalizeAlbum({result:{url:'https://example.org/page'}},key,album),null);
 assert.equal(normalizeAlbum({tracks:[{mp3:'https://example.org/song.mp3?apikey=test-secret'}]},key,album),null);
 assert.equal(normalizeAlbum({tracks:[{audio:'javascript:alert(1)'}]},key,album),null);
});
