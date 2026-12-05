// SimpMusic-inspired web integration: official YouTube Data API only.
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET') return res.status(405).json({error:'Método inválido.'});
  const key=process.env.YOUTUBE_API_KEY?.trim();
  if(req.query?.config==='1') return res.json({youtube:!!key,googleClientId:process.env.GOOGLE_OAUTH_CLIENT_ID?.trim()||'',spotifyClientId:process.env.SPOTIFY_CLIENT_ID?.trim()||''});
  const q=typeof req.query?.q==='string'?req.query.q.trim():'';
  if(q.length<2||q.length>120) return res.status(400).json({error:'Digite entre 2 e 120 caracteres.'});
  if(!key) return res.status(503).json({error:'A busca do YouTube precisa ser habilitada pelo administrador. Você ainda pode abrir um vídeo por link.'});
  try{
    const u=new URL('https://www.googleapis.com/youtube/v3/search');
    for(const [k,v] of Object.entries({part:'snippet',type:'video',videoCategoryId:'10',videoEmbeddable:'true',videoSyndicated:'true',safeSearch:'strict',maxResults:'20',regionCode:'BR',relevanceLanguage:'pt',q,key})) u.searchParams.set(k,v);
    const upstream=await fetch(u,{signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!upstream.ok) return res.status(upstream.status===429?429:502).json({error:'A busca do YouTube está indisponível ou atingiu sua cota.'});
    const data=await upstream.json();
    const tracks=(Array.isArray(data.items)?data.items:[]).filter(x=>/^[A-Za-z0-9_-]{11}$/.test(x?.id?.videoId||'')).map(x=>({id:x.id.videoId,title:String(x.snippet?.title||'Sem título').slice(0,240),artist:String(x.snippet?.channelTitle||'YouTube').slice(0,160)}));
    return res.json({tracks});
  }catch{return res.status(502).json({error:'Não foi possível consultar o YouTube. Tente novamente.'});}
}
