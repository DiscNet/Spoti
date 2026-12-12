/* Lazy metadata-only cover lookup; one small batch in flight, shared cache. */
(()=>{
 const cache=new Map(),pending=new Map(),waiting=new WeakMap();let timer=0,busy=false;
 const valid=u=>typeof u==='string'&&/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(u);
 const safe=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(?:i\.scdn\.co|mosaic\.scdn\.co|image-cdn(?:-ak|-fa)?\.spotifycdn\.com|lineup-images\.scdn\.co|wrapped-images\.spotifycdn\.com)$/.test(u.hostname)?u.href:''}catch{return ''}};
 function remember(url,cover){const value=safe(cover);if(valid(url)&&value){if(cache.size>=1500)cache.delete(cache.keys().next().value);cache.set(url,{cover:value,until:Infinity})}return value}
 function get(url){const e=cache.get(url);return e&&e.until>Date.now()?e.cover:''}
 function schedule(){if(!busy&&!timer&&pending.size)timer=setTimeout(flush,60)}
 function request(url,cb){if(!valid(url))return;const e=cache.get(url);if(e&&e.until>Date.now()){cb(e.cover);return}
 if(!pending.has(url))pending.set(url,new Set());pending.get(url).add(cb);schedule()}
 async function flush(){
  timer=0;if(busy||!pending.size)return;busy=true;const urls=[...pending.keys()].slice(0,12);
  let items=[];try{const r=await fetch('/api/spotify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'artwork',urls}),signal:AbortSignal.timeout(20000)});if(r.ok){const d=await r.json();if(Array.isArray(d.items))items=d.items}}catch{}
  for(const url of urls){const cover=remember(url,items.find(i=>i.url===url)?.cover)||get(url);if(!cover)cache.set(url,{cover:'',until:Date.now()+120000});
   const callbacks=pending.get(url);pending.delete(url);for(const cb of callbacks||[]){try{cb(cover)}catch{}}}
  busy=false;schedule();
 }
 const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);const task=waiting.get(e.target);waiting.delete(e.target);if(task&&e.target.isConnected)request(task.url,task.cb)}},{rootMargin:'140px'}):null;
 function observe(node,url,cb){if(!valid(url))return;if(observer){waiting.set(node,{url,cb});observer.observe(node)}else request(url,cb)}
 window.VimoSpotifyArtwork=Object.freeze({safe,remember,get,request,observe});
})();
