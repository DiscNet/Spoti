const MAX_IMAGE=4_000_000;
export function imageMime(bytes) {
  if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if(bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
  return null;
}
async function readImage(r){
  if(Number(r.headers.get('content-length')||0)>MAX_IMAGE){await r.body?.cancel();throw Error('TOO_LARGE')}
  const reader=r.body?.getReader();if(!reader)throw Error('EMPTY');
  const parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_IMAGE){await reader.cancel();throw Error('TOO_LARGE')}parts.push(Buffer.from(value));}}
  finally{reader.releaseLock()}
  return Buffer.concat(parts,size);
}
// Automatic language detection, English target. Never silently use the untranslated prompt.
export function parseEnglishTranslation(data){
  if(!Array.isArray(data?.[0]))return null;
  const english=data[0].map(part=>Array.isArray(part)&&typeof part[0]==='string'?part[0]:'').join('').trim();
  return english.length>=3&&english.length<=1600?english:null;
}
async function translateEnglish(prompt){
  const endpoint=new URL('https://translate.googleapis.com/translate_a/single');
  for(const [k,v] of Object.entries({client:'gtx',sl:'auto',tl:'en',dt:'t',q:prompt}))endpoint.searchParams.set(k,v);
  const r=await fetch(endpoint,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!r.ok){await r.body?.cancel();throw Error('TRANSLATION_FAILED')}
  const english=parseEnglishTranslation(await r.json());
  if(!english)throw Error('TRANSLATION_FAILED');
  return english;
}
const inappropriate=/\b(?:pornografia|pornographic|pornography|nudez explícita|child sexual|sexual abuse|gore|automutilação|self.harm|suicídio|suicide)\b/iu;

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
  if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
  const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Gerador de imagens não configurado.'});
  let prompt;try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;prompt=typeof body?.prompt==='string'?body.prompt.trim():''}catch{return res.status(400).json({error:'Descrição inválida.'})}
  if(prompt.length<3||prompt.length>800)return res.status(400).json({error:'Escreva uma descrição de 3 a 800 caracteres.'});
  // Basic guard for clearly inappropriate requests; does not replace provider moderation.
  if(inappropriate.test(prompt))return res.status(400).json({error:'Escolha uma descrição apropriada para todas as idades.'});
  let english;
  try{english=await translateEnglish(prompt)}catch{return res.status(502).json({error:'Não foi possível traduzir para inglês. Nenhuma imagem foi solicitada; tente novamente.'})}
  if(inappropriate.test(english))return res.status(400).json({error:'Escolha uma descrição apropriada para todas as idades.'});
  try{
    const endpoint=new URL('https://api.okarunsystem.com.br/api/ia/midjourney');
    endpoint.searchParams.set('apikey',key);endpoint.searchParams.set('prompt',english);
    // Generation may consume quota; never retry automatically.
    const r=await fetch(endpoint,{headers:{Accept:'image/png,image/jpeg,image/webp,application/octet-stream;q=0.8'},redirect:'error',signal:AbortSignal.timeout(100000)});
    if(!r.ok){const code=r.status;await r.body?.cancel();console.warn('Okarun Midjourney upstream',{status:code});return res.status(code===429?429:502).json({error:code===429?'Limite de gerações atingido. Tente mais tarde.':code===401||code===403?'O serviço recusou a solicitação.':'A geração não pôde ser concluída.',upstreamStatus:code})}
    const declared=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(declared&&!['image/png','image/jpeg','image/webp','application/octet-stream'].includes(declared)){await r.body?.cancel();return res.status(502).json({error:'O serviço não retornou uma imagem compatível.'})}
    const bytes=await readImage(r);const type=imageMime(bytes);
    if(!type||(declared.startsWith('image/')&&declared!==type))return res.status(502).json({error:'O serviço retornou uma imagem inválida.'});
    const encoded=encodeURIComponent(english);if(encoded.length<=6000)res.setHeader('X-Spoti-English-Prompt',encoded);
    res.setHeader('Content-Type',type);res.setHeader('Content-Length',bytes.length);return res.status(200).send(bytes);
  }catch(e){console.warn('Okarun Midjourney failure',{name:e?.name});return res.status(502).json({error:e.message==='TOO_LARGE'?'A imagem excedeu 4 MB, limite da resposta do servidor.':e.name==='TimeoutError'?'O gerador demorou demais para responder.':'Não foi possível gerar a imagem.'})}
}
