import config from '../server/account/config.js';
import login from '../server/account/login.js';
import signup from '../server/account/signup.js';
import session from '../server/account/session.js';
import community from '../server/account/community.js';

// Fixed routes only. Never dispatch to arbitrary modules or URLs.
const handlers = Object.freeze({config, login, signup, session, community});
export default function handler(req,res) {
 res.setHeader('Cache-Control','no-store');
 const route = req.query?.route;
 if (typeof route !== 'string' || !Object.hasOwn(handlers,route)) {
  return res.status(404).json({error:'Rota inválida.'});
 }
 return handlers[route](req,res);
}
