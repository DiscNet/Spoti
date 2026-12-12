import {guardRequest} from '../lib/request-guard.js';
import {parseBratQuery,renderBrat} from '../server/brat-render.js';
export default async function handler(req,res){
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Use GET.'})}
 if(!guardRequest(req,res,'brat'))return;
 let options;try{options=parseBratQuery(req.query)}catch(error){return res.status(400).json({error:error.message})}
 try{
  const png=await renderBrat(options);
  res.setHeader('Content-Type','image/png');res.setHeader('Content-Disposition','inline; filename="brat.png"');res.setHeader('Content-Length',String(png.length));return res.status(200).send(png);
 }catch(error){console.warn('vimo_brat_render_failed',error?.name);return res.status(500).json({error:'Não foi possível gerar a imagem.'})}
}
