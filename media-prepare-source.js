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

// The backend remains responsible for validating the exact supported link formats.
export function classifyInput(platform,value){
 const q=String(value??'').trim();if(!q)return {kind:'empty',value:q};
 const looksLikeLink=/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|open\.spotify\.com\/|(?:m\.)?youtube\.com\/|youtu\.be\/)/i.test(q);
 if(!looksLikeLink)return {kind:'term',value:q};
 try{const u=new URL(/^https?:\/\//i.test(q)?q:'https://'+q);
 const hosts=platform==='spotify'?['open.spotify.com']:platform==='youtube'?['youtube.com','www.youtube.com','m.youtube.com','youtu.be']:[];
 if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.includes(u.hostname))return {kind:'invalid',value:q};
 return {kind:'link',value:u.href};
 }catch{return {kind:'invalid',value:q}}
}
