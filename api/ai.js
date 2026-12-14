import {featureAllowed} from '../server/account/admin-console.js';
import chatHandler from '../ai/chat.js';
import imagineHandler from '../ai/imagine.js';
import removebgHandler from '../ai/removebg.js';
import upscaleHandler from '../ai/upscale.js';

const handlers={chat:chatHandler,imagine:imagineHandler,removebg:removebgHandler,upscale:upscaleHandler};

export default async function handler(req,res){
 if(!await featureAllowed(req,res,'ai'))return;
  const action=typeof req.query?.action==='string'
    ?req.query.action
    :new URL(req.url,'http://localhost').searchParams.get('action');
  const selected=Object.hasOwn(handlers,action)?handlers[action]:null;
  if(!selected)return res.status(404).json({error:'Recurso de IA não encontrado.'});
  return selected(req,res);
}
