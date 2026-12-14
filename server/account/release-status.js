// Public release telemetry. Fixed repository, no private deployment details or credentials returned.
const STATUS_URL='https://api.github.com/repos/DiscNet/Spoti/commits/main/status';
const SHA=/^[a-f0-9]{40}$/i;
const TTL=60000;
export function normalizeReleaseStatus(payload){
 if(!SHA.test(payload?.sha||'')||!Array.isArray(payload.statuses))return {state:'unknown'};
 const status=payload.statuses.find(s=>s?.context==='Vercel');
 if(!status)return {state:'unknown'};
 const raw=String(status.state||'').toLowerCase(),desc=String(status.description||'').toLowerCase();
 const state=raw==='pending'?(/\b(queue|queued|waiting|scheduled)\b/.test(desc)?'queued':'deploying'):raw==='success'?'ready':raw==='failure'||raw==='error'?'failed':'unknown';
 const when=Date.parse(status.updated_at||status.created_at||'');
 if(state==='unknown'||!Number.isFinite(when))return {state:'unknown'};
 return {state,commit:payload.sha.toLowerCase(),updatedAt:new Date(when).toISOString()};
}
export function createReleaseStatusHandler(fetcher=fetch,now=Date.now){
 let cached=null,until=0,inflight=null;
 async function read(){
  if(cached&&now()<until)return cached;
  if(inflight)return inflight;
  inflight=(async()=>{try{
   const response=await fetcher(STATUS_URL,{headers:{Accept:'application/vnd.github+json','User-Agent':'VimoBr-release-status','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('status_unavailable');
   const data=normalizeReleaseStatus(await response.json());cached=data;until=now()+TTL;return data;
  }catch{cached={state:'unknown'};until=now()+120000;return cached}finally{inflight=null}})();
  return inflight;
 }
 return async(req,res)=>{
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método inválido.'})}
  // Cache the same sanitized public result at the edge, never personalized data.
  res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=60');
  return res.status(200).json(await read());
 }
}
export default createReleaseStatusHandler();
