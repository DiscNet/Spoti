// Use official embed URLs only; no media extraction or automatic download.
export function embedSource(platform,raw){
 if(typeof raw!=='string')return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 if(platform==='spotify'&&u.hostname==='open.spotify.com'){
 const m=u.pathname.match(/^\/track\/([A-Za-z0-9]{22})\/?$/);return m?{embed:'https://open.spotify.com/embed/track/'+m[1],official:'https://open.spotify.com/track/'+m[1]}:null}
 if(platform==='youtube'&&u.hostname==='www.youtube.com'&&u.pathname==='/watch'){
 const id=u.searchParams.get('v');return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?{embed:'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0',official:'https://www.youtube.com/watch?v='+id}:null}
 }catch{}return null;
}
