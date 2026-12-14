import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
import {authorizeApiKey} from '../server/account/api-keys.js';
import {authorizeDocsAccess} from '../server/account/docs-access.js';
import {parseBratQuery,renderBrat} from '../server/brat-render.js';
import {renderBratGif} from '../server/brat-gif.js';
import {parseWelcomeQuery,parseWelcomeCompactQuery,renderWelcome,renderWelcomeCompact} from '../server/welcome-render.js';
export default async function handler(req,res){
 if(!await featureAllowed(req,res,'brat'))return;
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'||req.method==='OPTIONS')res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
 if(req.method==='OPTIONS')return res.status(204).end();
 const internal=req.method==='POST';
 if(req.method!=='GET'&&!internal){res.setHeader('Allow','GET, POST, OPTIONS');return res.status(405).json({error:'Método inválido.'})}
 const animated=req.query?.format==='gif',compact=req.query?.format==='welcome-compact',welcome=compact||req.query?.format==='welcome';
 if(!guardRequest(req,res,welcome?'welcome':animated?'brat-gif':'brat'))return;
 try{
  const auth=internal?await authorizeDocsAccess(req):await authorizeApiKey(req.query?.apikey);
  if(!auth.ok)return res.status(auth.status).json({error:auth.error});
  const input=internal?req.body:req.query;
  if(!input||typeof input!=='object'||Array.isArray(input))return res.status(400).json({error:'Parâmetros inválidos.'});
  let options;try{options=compact?parseWelcomeCompactQuery(input):welcome?parseWelcomeQuery(input):parseBratQuery(input)}catch(error){return res.status(400).json({error:error.message})}
  const bytes=compact?await renderWelcomeCompact(options):welcome?await renderWelcome(options):animated?await renderBratGif(options):await renderBrat(options);
  res.setHeader('Content-Type',animated?'image/gif':'image/png');res.setHeader('Content-Disposition',compact?'inline; filename="welcome-compact.png"':welcome?'inline; filename="welcome.png"':animated?'inline; filename="brat.gif"':'inline; filename="brat.png"');res.setHeader('Content-Length',String(bytes.length));return res.status(200).send(bytes);
 }catch(error){if(error?.name==='WelcomeImageError')return res.status(422).json({error:'Imagem indisponível ou inválida. Use PNG, JPG ou WebP de até 3 MiB.'});if(error?.name==='WelcomeTooLarge')return res.status(413).json({error:'PNG excede o limite de tamanho.'});if(error?.name==='BratGifTooManyWords')return res.status(400).json({error:'O BRAT animado aceita até 24 palavras por GIF.'});if(error?.name==='BratGifTooLarge')return res.status(413).json({error:'GIF excede o limite de tamanho.'});if(error?.name==='LicensedEmojiUnavailable')return res.status(503).json({error:'Conjunto original de emojis temporariamente indisponível.'});console.warn('vimo_brat_render_failed',error?.name);return res.status(500).json({error:'Não foi possível gerar a imagem.'})}
}
