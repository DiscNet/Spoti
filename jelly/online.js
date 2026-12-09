// Private two-player room transport. PeerJS Cloud is signaling only.
const CDN='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const PREFIX='jelly-v2-';
const CONTROL='jelly-control-v2',FAST='jelly-fast-v2',GRACE=45000;
let library;
function loadPeer(){
 if(window.Peer)return Promise.resolve(window.Peer);
 if(!library)library=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=CDN;s.async=true;s.onload=()=>window.Peer?resolve(window.Peer):reject(Error('Biblioteca indisponível'));s.onerror=()=>reject(Error('Não foi possível carregar a conexão online'));document.head.append(s)}).catch(e=>{library=null;throw e});
 return library
}
export function roomCode(){const a=new Uint32Array(1);do{crypto.getRandomValues(a)}while(a[0]>=4294000000);return String(a[0]%1000000).padStart(6,'0')}
export function normalizeCode(value){return String(value||'').replace(/[\s-]/g,'').toUpperCase()}
export function validCode(value){return /^\d{6}$/.test(value)}
export function cleanLobby(x){
 if(!x||!Number.isInteger(x.color)||x.color<0||x.color>11||!Number.isInteger(x.team)||x.team<0||x.team>3||!Array.isArray(x.loadout)||x.loadout.length!==3)return null;
 const a=x.loadout,fixed=a.filter(v=>v!==null&&v!==14);if(a.some(v=>v!==null&&![3,9,14,16,24,25,26,29].includes(v))||new Set(fixed).size!==fixed.length)return null;
 return {color:x.color,team:x.team,loadout:[...a],ready:x.ready===true}
}
export function cleanInput(x){
 const unit=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
 const direction=x?.direction?{x:unit(x.direction.x),y:unit(x.direction.y)}:null;
 const move=x?.move&&Number.isFinite(x.move.x)&&Number.isFinite(x.move.y)?{x:unit(x.move.x),y:unit(x.move.y)}:null;
 if(move){const length=Math.hypot(move.x,move.y);if(length>1){move.x/=length;move.y/=length}}
 const pointer=x?.pointer&&Number.isFinite(x.pointer.x)&&Number.isFinite(x.pointer.y)?{x:Math.max(0,Math.min(1280,x.pointer.x)),y:Math.max(0,Math.min(720,x.pointer.y))}:null;
 return {left:x?.left===true,right:x?.right===true,up:x?.up===true,down:x?.down===true,jump:x?.jump===true,slots:[0,1,2].map(i=>x?.slots?.[i]===true),direction,pointer,move}
}
export class OnlineRoom{
 constructor(callbacks){this.cb=callbacks;this.generation=0;this.peer=null;this.conn=null;this.fast=null;this.role=null;this.code='';this.connected=false;this.recovering=false;this.remoteId=null;this.seq=0;this.received={};this.ping=null;this.retries=0;this.retryTimer=null;this.graceTimer=null;this.timer=null;this.heartbeat=null;this.everConnected=false}
 async open(role,code){
  this.close();const gen=this.generation;this.role=role;this.code=role==='host'?roomCode():normalizeCode(code);
  if(!validCode(this.code)){this.close();throw Error('Informe os seis números do ID')}
  try{
   const Peer=await loadPeer();if(gen!==this.generation)return;
   await new Promise((resolve,reject)=>{
    let settled=false;
    const fail=e=>{if(settled)return;settled=true;clearTimeout(this.timer);reject(e instanceof Error?e:Error(String(e)))};
    const done=()=>{if(settled)return;settled=true;clearTimeout(this.timer);resolve()};
    this.timer=setTimeout(()=>fail(Error('Tempo limite de conexão excedido')),25000);
    const create=()=>{
     if(gen!==this.generation||settled)return;
     const peer=this.peer=role==='host'?new Peer(PREFIX+this.code,{debug:0}):new Peer({debug:0});
     peer.on('error',e=>{
      if(gen!==this.generation||this.peer!==peer)return;
      if(!settled&&role==='host'&&e.type==='unavailable-id'&&this.retries++<8){this.peer=null;peer.destroy();this.code=roomCode();create();return}
      if(!settled){fail(Error(e.type==='peer-unavailable'?'Sala não encontrada ou anfitrião offline':'Conexão indisponível: '+(e.type||'erro')));return}
      // Signaling failures do not mean the existing data channel is dead.
      this.cb.status?.(this.connected?'Conexão direta ativa':'Restabelecendo conexão…');
      if(peer.disconnected&&!peer.destroyed)this.retrySignaling(gen)
     });
     peer.on('disconnected',()=>{if(gen===this.generation&&this.peer===peer)this.retrySignaling(gen)});
     peer.on('connection',c=>{
      if(gen!==this.generation||this.peer!==peer||role!=='host'){c.close();return}
      if(c.label===FAST){if(c.peer===this.remoteId&&this.conn)this.attachFast(c,gen);else c.close();return}
      if(c.label!==CONTROL||(this.remoteId&&c.peer!==this.remoteId)||this.conn){c.on('open',()=>{try{c.send({v:2,t:'full'})}catch{}setTimeout(()=>c.close(),300)});return}
      this.remoteId=c.peer;this.attach(c,gen)
     });
     peer.on('open',()=>{
      if(gen!==this.generation||this.peer!==peer)return;
      if(role==='host')done();else if(!this.conn&&!this.connected)this.connectGuest(gen,settled?null:done,settled?null:fail)
     });
    };create()
   });
  }catch(e){if(gen===this.generation)this.close();throw e}
 }
 retrySignaling(gen){
  const peer=this.peer;if(!peer||peer.destroyed||!peer.disconnected||gen!==this.generation)return;
  try{peer.reconnect()}catch{}
  setTimeout(()=>{if(gen===this.generation&&this.peer===peer&&peer.disconnected)this.retrySignaling(gen)},2500)
 }
 connectGuest(gen,done,fail){
  if(gen!==this.generation||this.conn||this.peer?.destroyed||!this.peer?.open)return;
  try{const c=this.peer.connect(PREFIX+this.code,{reliable:true,serialization:'json',label:CONTROL});this.attach(c,gen,done,fail)}catch(e){if(fail)fail(e);else this.scheduleRetry(gen)}
 }
 attach(conn,gen,resolve,fail){
  this.conn=conn;let opened=false;
  const alive=()=>gen===this.generation&&this.conn===conn;
  conn.on('open',()=>{
   if(!alive())return;opened=true;const resumed=this.everConnected;this.connected=true;this.everConnected=true;this.recovering=false;clearTimeout(this.timer);clearTimeout(this.retryTimer);clearTimeout(this.graceTimer);this.received={};this.seq=0;
   if(this.role==='guest'){try{this.attachFast(this.peer.connect(PREFIX+this.code,{reliable:false,serialization:'json',label:FAST}),gen)}catch{}}
   clearInterval(this.heartbeat);this.heartbeat=setInterval(()=>this.send('ping',{at:performance.now()}),1500);
   resolve?.();this.cb.connected?.(resumed)
  });
  conn.on('data',m=>{if(alive())this.receive(m)});
  const ended=()=>{
   if(!alive())return;this.conn=null;this.connected=false;this.closeFast();clearInterval(this.heartbeat);
   try{conn.close()}catch{}
   if(!opened&&!this.everConnected){if(this.role==='guest')fail?.(Error('Não foi possível entrar na sala'));else this.remoteId=null;return}
   this.recover(gen)
  };
  conn.on('close',ended);
  // A DataConnection error may be transient. Wait for the channel/ICE to close.
  conn.on('error',()=>{if(alive()&&conn.dataChannel?.readyState==='closed')ended()});
  setTimeout(()=>{if(alive()&&!opened)ended()},12000)
 }
 attachFast(conn,gen){
  this.closeFast();this.fast=conn;
  conn.on('data',m=>{if(gen===this.generation&&this.fast===conn)this.receive(m)});
  const end=()=>{if(gen===this.generation&&this.fast===conn){this.fast=null;try{conn.close()}catch{}}};
  conn.on('close',end);conn.on('error',end)
 }
 closeFast(){const c=this.fast;this.fast=null;try{c?.close()}catch{}}
 receive(m){
  if(!m||m.v!==2||typeof m.t!=='string')return;
  if(m.t==='full'){this.cb.lost?.('Sala cheia');return}
  if(m.t==='ping'){this.send('pong',{at:m.at});return}
  if(m.t==='pong'){if(Number.isFinite(m.at)){const ms=performance.now()-m.at;if(ms>=0&&ms<60000){this.ping=Math.round(ms);this.cb.ping?.(this.ping)}}return}
  if(m.t==='snapshot'||m.t==='input'){if(!Number.isSafeInteger(m.seq)||m.seq<=(this.received[m.t]||0))return;this.received[m.t]=m.seq}
  this.cb.message?.(m)
 }
 recover(gen){
  if(gen!==this.generation)return;
  if(!this.recovering){this.recovering=true;this.cb.interrupted?.();this.graceTimer=setTimeout(()=>{
    if(gen!==this.generation||this.connected)return;this.recovering=false;clearTimeout(this.retryTimer);this.remoteId=null;this.cb.lost?.('Conexão perdida após 45 segundos')
   },GRACE)}
  this.scheduleRetry(gen)
 }
 scheduleRetry(gen){
  if(this.role!=='guest'||gen!==this.generation||!this.recovering)return;
  clearTimeout(this.retryTimer);this.retryTimer=setTimeout(()=>{
   if(gen!==this.generation||!this.recovering||this.connected)return;
   if(this.peer?.disconnected)this.retrySignaling(gen);
   if(!this.conn)this.connectGuest(gen);
   this.scheduleRetry(gen)
  },1500)
 }
 send(t,data={},volatile=false){
  if(!this.connected||!this.conn?.open)return false;
  const c=volatile&&this.fast?.open?this.fast:this.conn;
  if(volatile&&(c.bufferSize>0||c.dataChannel?.bufferedAmount>8192))return false;
  const packet={v:2,t,...data};if(t==='snapshot'||t==='input')packet.seq=++this.seq;
  try{c.send(packet);return true}catch{return false}
 }
 close(){
  this.generation++;clearTimeout(this.timer);clearTimeout(this.retryTimer);clearTimeout(this.graceTimer);clearInterval(this.heartbeat);this.closeFast();
  const c=this.conn,p=this.peer;this.conn=null;this.peer=null;this.connected=false;this.recovering=false;this.role=null;this.code='';this.remoteId=null;this.everConnected=false;this.retries=0;this.seq=0;this.received={};this.ping=null;try{c?.close()}catch{}try{p?.destroy()}catch{}
 }
}
