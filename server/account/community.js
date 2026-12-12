// Public leaderboard exposes only explicitly chosen aliases and aggregated points.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método inválido.'})}
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'').trim();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key)return res.status(503).json({error:'Comunidade indisponível.'});
 try{
  const r=await fetch(url+'/rest/v1/rpc/vimo_community_board',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'});
  if(!r.ok)return res.status(503).json({error:'Comunidade ainda não configurada.'});
  const data=await r.json(),alias=x=>typeof x?.alias==='string'&&x.alias.length>=3&&x.alias.length<=32?x.alias:null;
  const owner=alias(data?.owner),ranking=(Array.isArray(data?.ranking)?data.ranking:[]).filter(x=>alias(x)&&Number.isInteger(x.points)&&x.points>=1&&x.points<=30).slice(0,20).map(x=>({alias:alias(x),points:x.points}));
  return res.status(200).json({owner:owner?{alias:owner}:null,ranking})
 }catch{return res.status(503).json({error:'Comunidade indisponível.'})}
}
