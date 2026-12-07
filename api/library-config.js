// Only public project configuration is exposed. Never expose a service role key.
export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método inválido'})}
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,'');
 const key=(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'').trim();
 let valid=key.startsWith('sb_publishable_');
 if(!valid){try{valid=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon'}catch{}}
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!valid)return res.status(503).json({configured:false});
 return res.status(200).json({configured:true,url,key,bucket:'vimo-library'});
}
