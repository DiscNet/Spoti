export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST') return res.status(405).json({error:'Método inválido.'});
const key=process.env.TOKITO_API_KEY?.trim();
if(!key) return res.status(503).json({error:'Token da Tokito não configurado.'});
let url;
try { const raw=typeof req.body==='string'?JSON.parse(req.body):req.body; const u=new URL(raw.url); if(u.protocol!=='https:'||u.hostname!=='open.spotify.com'||u.username||u.password||u.port||!/^\/(?:intl-[a-z-]+\/)?track\/[A-Za-z0-9]{22}\/?$/.test(u.pathname)) throw Error(); url='https://open.spotify.com/track/'+u.pathname.split('/').filter(Boolean).at(-1); } catch {return res.status(400).json({error:'Informe um link válido de uma faixa do Spotify.'});}
try{
const endpoint=new URL('https://tokito-apis.com.br/api/downloads/spotify-mp3');endpoint.searchParams.set('url',url);endpoint.searchParams.set('apikey',key);
const r=await fetch(endpoint,{headers:{Accept:'application/json, audio/mpeg, audio/*;q=0.9','User-Agent':'Spoti/1.0 (+https://github.com/DiscNet/Spoti)'},redirect:'error',signal:AbortSignal.timeout(50000)});
if(!r.ok){
const challenge=r.headers.get('cf-mitigated')==='challenge';
const ray=r.headers.get('cf-ray');
console.warn('Tokito upstream response',{status:r.status,contentType:r.headers.get('content-type'),region:process.env.VERCEL_REGION||'local',challenge,ray,server:r.headers.get('server')});
const error=r.status===403?(challenge?'O Cloudflare da Tokito exige verificação. O fornecedor precisa autorizar o acesso da API.':'A Tokito recusou o acesso (403). '+(ray?'Referência Cloudflare: '+ray+'. ':'')+'Confirme as permissões com o fornecedor.'):r.status===401?'Token da Tokito não autorizado (401).':r.status===429?'Limite de requisições da Tokito atingido (429).':'A Tokito retornou HTTP '+r.status+'.';
return res.status(502).json({error,source:'tokito',upstreamStatus:r.status,challenge,reference:ray||undefined});
}
const type=r.headers.get('content-type')||'';
if(type.startsWith('audio/')){const buffer=Buffer.from(await r.arrayBuffer());if(buffer.length>4000000)return res.status(502).json({error:'Arquivo excede o limite de resposta da função. A API precisa fornecer um link direto.'});res.setHeader('Content-Type',type);res.setHeader('Content-Disposition','attachment; filename="spoti.mp3"');return res.send(buffer);}
let data;try{data=await r.json()}catch{return res.status(502).json({error:'A Tokito não retornou JSON nem áudio.'});}
const candidates=[data.result,data.data,data.result?.data,data];
let audio;
for(const x of candidates){const vals=typeof x==='string'?[x]:[x?.download,x?.downloadUrl,x?.download_url,x?.mp3,x?.audio,x?.url,x?.link,x?.audio?.url];for(const v of vals){if(typeof v!=='string')continue;try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname!=='open.spotify.com'&&!v.includes(key)){audio=u.href;break;}}catch{}}if(audio)break;}
if(!audio)return res.status(502).json({error:'A resposta da Tokito não contém um link de áudio reconhecido.'});
const meta=candidates.find(x=>typeof x?.title==='string'||typeof x?.name==='string')||{};
return res.json({audio,title:typeof meta.title==='string'?meta.title:typeof meta.name==='string'?meta.name:'Faixa preparada'});
}catch(err){console.warn('Tokito connection failed',{name:err?.name,region:process.env.VERCEL_REGION||'local'});return res.status(502).json({error:err?.name==='TimeoutError'?'A Tokito demorou demais para responder.':'Não foi possível conectar à Tokito.',source:'tokito'});}
}