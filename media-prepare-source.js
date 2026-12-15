// Pass only canonical links to the existing authorized-media preparation forms.
export function prepareSource(platform,raw){
 if(typeof raw!=='string')return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 if(platform==='tiktok'){
 const short=['vm.tiktok.com','vt.tiktok.com'].includes(u.hostname);
 if(!short&&!['tiktok.com','www.tiktok.com','m.tiktok.com'].includes(u.hostname))return null;
 if(short?!/^\/[A-Za-z0-9_-]{3,80}\/?$/.test(u.pathname):!/^\/(?:@[A-Za-z0-9._-]+\/(?:video|photo)\/\d{5,25}|t\/[A-Za-z0-9_-]{3,80})\/?$/.test(u.pathname))return null;
 u.search='';u.hash='';return u.href;
 }
 if(platform==='spotify'&&u.hostname==='open.spotify.com'){
 const m=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})\/?$/);return m?'https://open.spotify.com/'+m[1]+'/'+m[2]:null}
 if(platform==='youtube'&&['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(u.hostname)){
 const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):/^\/(?:shorts|live)\//.test(u.pathname)?u.pathname.split('/')[2]:null;return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:null}
 }catch{}return null;
}

// The backend remains responsible for validating the exact supported link formats.
export function classifyInput(platform,value){
 const q=String(value??'').trim();if(!q)return {kind:'empty',value:q};
 const looksLikeLink=/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|open\.spotify\.com\/|(?:m\.)?youtube\.com\/|youtu\.be\/|(?:m\.|vm\.|vt\.)?tiktok\.com\/)/i.test(q);
 if(!looksLikeLink)return {kind:'term',value:q};
 try{const u=new URL(/^https?:\/\//i.test(q)?q:'https://'+q);
 const hosts=platform==='spotify'?['open.spotify.com']:platform==='youtube'?['youtube.com','www.youtube.com','m.youtube.com','youtu.be']:platform==='tiktok'?['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com']:[];
 if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.includes(u.hostname))return {kind:'invalid',value:q};
 const canonical=prepareSource(platform,u.href);return canonical?{kind:'link',value:canonical}:{kind:'invalid',value:q};
 }catch{return {kind:'invalid',value:q}}
}
