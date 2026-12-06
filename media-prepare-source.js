// Pass only canonical links to the existing authorized-media preparation forms.
export function prepareSource(platform,raw){
 if(typeof raw!=='string')return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 if(platform==='spotify'&&u.hostname==='open.spotify.com'){
 const m=u.pathname.match(/^\/track\/([A-Za-z0-9]{22})\/?$/);return m?'https://open.spotify.com/track/'+m[1]:null}
 if(platform==='youtube'&&u.hostname==='www.youtube.com'&&u.pathname==='/watch'){
 const id=u.searchParams.get('v');return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:null}
 }catch{}return null;
}
