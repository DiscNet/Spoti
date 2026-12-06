import {guardRequest} from './request-guard.js';
const paths=Object.freeze({normal:'/api/fazernick',pro:'/api/fazernick/pro'});
export function nickEndpoint(mode,name,key){
 if(!Object.hasOwn(paths,mode)||typeof name!=='string'||!name.trim()||Array.from(name.trim()).length>40||/[\x00-\x1f\x7f]/.test(name))throw Error('invalid');
 const url=new URL(paths[mode],'https://api.okarunsystem.com.br');url.searchParams.set('nome',name.trim());url.searchParams.set('apikey',key);return url;
}
export function normalizeNicks(data,key=''){
 if(!data||data.success===false||data.status===false||data.error)return [];
 const out=[],seen=new Set();let visits=0;
 const ignored=new Set(['status','success','message','mensagem','error','erro','creator','author','api','apikey','timestamp','code','count','total','nome','name','input','original']);
 function walk(value,depth=0){if(++visits>3000||depth>9||out.length>=120||value==null)return;
 if(typeof value==='string'){const s=value.trim();if(s&&Array.from(s).length<=180&&!/[\x00-\x1f\x7f]/.test(s)&&!/^https?:\/\//i.test(s)&&!(key&&s.includes(key))&&!seen.has(s)){seen.add(s);out.push(s)}return}
 if(Array.isArray(value)){for(const v of value.slice(0,250))walk(v,depth+1);return}
 if(typeof value==='object'){for(const [k,v] of Object.entries(value).slice(0,250)){if(!ignored.has(k.toLowerCase()))walk(v,depth+1)}}
 }
 walk(data);return out;
}
async function readJson(r){const max=256000;if(Number(r.headers.get('content-length')||0)>max){await r.body?.cancel();throw Error('large')}const reader=r.body?.getReader();if(!reader)throw Error('empty');let n=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('large')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}return JSON.parse(Buffer.concat(chunks,n).toString('utf8'))}
export default async function nickHandler(req,res,body){
 if(!guardRequest(req,res,'nick'))return;
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Gerador não configurado.'});
 let endpoint;try{endpoint=nickEndpoint(body.mode,body.name,key)}catch{return res.status(400).json({error:'Informe um apelido de até 40 caracteres.'})}
 try{const r=await fetch(endpoint,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'application/json','User-Agent':'VimoBr/1.0'}});
 if(!r.ok){const status=r.status;await r.body?.cancel();return res.status(status===429?429:502).json({error:status===429?'Limite de solicitações atingido.':'O gerador está indisponível no momento.'})}
 const data=await readJson(r);const nicks=normalizeNicks(data,key);if(!nicks.length)return res.status(502).json({error:'O serviço não retornou nicks reconhecidos.'});return res.json({nicks});
 }catch{return res.status(502).json({error:'Não foi possível gerar os nicks.'})}
}
