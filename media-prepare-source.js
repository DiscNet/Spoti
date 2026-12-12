// Pass only canonical links to the existing authorized-media preparation forms.
export function prepareSource(platform,raw){
 if(typeof raw!=='string')return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 if(platform==='spotify'&&u.hostname==='open.spotify.com'){
 const m=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})\/?$/);return m?'https://open.spotify.com/'+m[1]+'/'+m[2]:null}
 if(platform==='youtube'&&['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(u.hostname)){
 const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):/^\/(?:shorts|live)\//.test(u.pathname)?u.pathname.split('/')[2]:null;return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:null}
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
 const canonical=prepareSource(platform,u.href);return canonical?{kind:'link',value:canonical}:{kind:'invalid',value:q};
 }catch{return {kind:'invalid',value:q}}
}
