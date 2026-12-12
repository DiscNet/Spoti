import test from 'node:test';
import assert from 'node:assert/strict';
import {spotifyContent,playlistEndpoint,playlistLimit,normalizePlaylist} from '../lib/spotify-album.js';
const url='https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',track='https://open.spotify.com/track/1123456789abcdefghijkl';
test('playlist endpoint canonicalizes links and validates requested limit',()=>{
 const p=playlistEndpoint(url+'?si=demo','secret',20);
 assert.equal(p.pathname,'/api/dl/spotify/playlist');assert.equal(p.searchParams.get('url'),url);assert.equal(p.searchParams.get('limit'),'20');
 assert.equal(playlistEndpoint(url,'secret',1000,true).searchParams.get('complete'),'true');
 assert.throws(()=>playlistLimit(1001));assert.throws(()=>playlistLimit(0));assert.throws(()=>playlistEndpoint(track,'secret'));
});
test('playlist retains order and repetitions, reports partial, does not expose audio',()=>{
 const item={track:{name:'Track',external_urls:{spotify:track},audio:'https://example.org/demo.mp3'}};
 const p=normalizePlaylist({data:{playlist:{name:'Demo',owner:{display_name:'Owner'},tracks:{items:[item,item],total:5}},complete:false}},'secret',url,20);
 assert.equal(p.kind,'playlist');assert.equal(p.title,'Demo');assert.equal(p.artist,'Owner');assert.equal(p.tracks.length,2);assert.equal(p.tracks[0].url,track);assert.equal(p.tracks[0].audio,undefined);assert.equal(p.complete,false);assert.equal(p.totalTracks,5);
});
test('complete is only reported with explicit confirmation and matching count',()=>{
 const data={name:'Demo',tracks:[{url:track}],total_tracks:1,complete:true};
 assert.equal(normalizePlaylist(data,'secret',url).complete,true);
 assert.equal(normalizePlaylist({...data,total_tracks:3},'secret',url).complete,false);
 assert.equal(normalizePlaylist({...data,complete:undefined},'secret',url).complete,false);
 assert.equal(normalizePlaylist({data:{unexpected:true}},'secret',url),null);
});

test('matches actual Okarun resultado payload and accepts playlist mosaic art',()=>{
 const data={status:true,criador:'Provider',resultado:{id:'37i9dQZF1DXcBWIGoYBM5M',uri:'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',name:'Demo playlist',owner:'Owner',image:'https://mosaic.scdn.co/640/example',external_url:url,total_tracks:1,tracks:[{id:'1123456789abcdefghijkl',name:'Demo song',artists:'Demo artist',album:'Demo album',duration_ms:187930,duration:'3:07',preview_url:null,external_url:track}]}};
 const p=normalizePlaylist(data,'secret',url);
 assert.equal(p.cover,'https://mosaic.scdn.co/640/example');assert.equal(p.artist,'Owner');assert.equal(p.tracks[0].durationLabel,'3:07');assert.equal(p.tracks[0].album,'Demo album');assert.equal(p.tracks[0].cover,undefined);
 data.resultado.tracks[0].image='https://i.scdn.co/image/demo';
 assert.equal(normalizePlaylist(data,'secret',url).tracks[0].cover,'https://i.scdn.co/image/demo');
});
