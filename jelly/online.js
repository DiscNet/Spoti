// Private two-player room transport. PeerJS Cloud is signaling only.
const CDN='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const PREFIX='jelly-v1-';
let library;
function loadPeer(){
 if(window.Peer)return Promise.resolve(window.Peer);
 if(!library)library=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=CDN;s.async=true;s.onload=()=>window.Peer?resolve(window.Peer):reject(Error('Biblioteca indisponível'));s.onerror=()=>reject(Error('Não foi possível carregar a conexão online'));document.head.append(s)}).catch(e=>{library=null;throw e});
 return library
}
export function roomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}
export function normalizeCode(value){return String(value||'').replace(/[\s-]/g,'').toUpperCase()}
export function validCode(value){return /^[A-F0-9]{16}$/.test(value)}
export function cleanLobby(x){
 if(!x||!Number.isInteger(x.color)||x.color<0||x.color>11||!Number.isInteger(x.team)||x.team<0||x.team>3||!Array.isArray(x.loadout)||x.loadout.length!==3)return null;
 const a=x.loadout;if(a.some(v=>v!==null&&![3,16,24].includes(v))||new Set(a.filter(v=>v!==null)).size!==a.filter(v=>v!==null).length)return null;
 return {color:x.color,team:x.team,loadout:[...a],ready:x.ready===true}
}
export function cleanInput(x){
 const unit=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
 const direction=x?.direction?{x:unit(x.direction.x),y:unit(x.direction.y)}:null;
 const pointer=x?.pointer&&Number.isFinite(x.pointer.x)&&Number.isFinite(x.pointer.y)?{x:Math.max(0,Math.min(1280,x.pointer.x)),y:Math.max(0,Math.min(720,x.pointer.y))}:null;
 return {left:x?.left===true,right:x?.right===true,up:x?.up===true,down:x?.down===true,jump:x?.jump===true,slots:[0,1,2].map(i=>x?.slots?.[i]===true),direction,pointer}
}
export class OnlineRoom{
 constructor(callbacks){this.cb=callbacks;this.peer=null;this.conn=null;this.role=null;this.code='';this.connected=false;this.generation=0;this.timer=null}
 async open(role,code){
  this.close();const gen=this.generation;this.role=role;this.code=role==='host'?roomCode():normalizeCode(code);
  if(!validCode(this.code)){this.close();throw Error('Informe um ID de sala válido')}
  try{
   const Peer=await loadPeer();if(gen!==this.generation)return;
   await new Promise((resolve,reject)=>{
    const fail=e=>{clearTimeout(this.timer);reject(e instanceof Error?e:Error(String(e)))};
    this.timer=setTimeout(()=>fail(Error('Tempo limite de conexão excedido')),20000);
    const peer=this.peer=role==='host'?new Peer(PREFIX+this.code.toLowerCase(),{debug:0}):new Peer({debug:0});
    peer.on('error',e=>{if(gen!==this.generation)return;if(!this.connected)fail(Error(e.type==='peer-unavailable'?'Sala não encontrada ou anfitrião offline':'Conexão indisponível: '+(e.type||'erro')));else this.cb.status?.('Sinalização indisponível; conexão direta pode continuar')});
    peer.on('disconnected',()=>{if(gen===this.generation&&!peer.destroyed)try{peer.reconnect()}catch{}});
    peer.on('connection',c=>{if(gen!==this.generation||role!=='host'||this.conn){c.on('open',()=>{c.send({v:1,t:'full'});c.close()});return}this.attach(c,gen)});
    peer.on('open',()=>{if(gen!==this.generation)return;if(role==='host'){clearTimeout(this.timer);resolve()}else{const c=peer.connect(PREFIX+this.code.toLowerCase(),{reliable:true,serialization:'json',label:'jelly-v1'});this.attach(c,gen,resolve,fail)}});
   });
  }catch(e){if(gen===this.generation)this.close();throw e}
 }
 attach(conn,gen,resolve,fail){
  this.conn=conn;let lastInput=0;
  conn.on('open',()=>{if(gen!==this.generation||this.conn!==conn)return;this.connected=true;clearTimeout(this.timer);resolve?.();this.cb.connected?.()});
  conn.on('data',m=>{if(gen!==this.generation||this.conn!==conn||!m||m.v!==1||typeof m.t!=='string')return;if(m.t==='full'){this.cb.lost?.('Sala cheia');return}if(m.t==='input'){const now=performance.now();if(now-lastInput<8)return;lastInput=now}this.cb.message?.(m)});
  const ended=()=>{if(gen!==this.generation||this.conn!==conn)return;const was=this.connected;this.conn=null;this.connected=false;if(!was)fail?.(Error('Não foi possível entrar na sala'));else this.cb.lost?.('O outro jogador desconectou')};
  conn.on('close',ended);conn.on('error',ended);
  if(this.role==='host')setTimeout(()=>{if(gen===this.generation&&this.conn===conn&&!this.connected){this.conn=null;conn.close()}},20000)
 }
 send(t,data={},volatile=false){if(!this.connected||!this.conn?.open)return false;if(volatile&&(this.conn.bufferSize>2||this.conn.dataChannel?.bufferedAmount>96000))return false;try{this.conn.send({v:1,t,...data});return true}catch{return false}}
 close(){this.generation++;clearTimeout(this.timer);const c=this.conn,p=this.peer;this.conn=null;this.peer=null;this.connected=false;this.role=null;this.code='';try{c?.close()}catch{}try{p?.destroy()}catch{}}
}
