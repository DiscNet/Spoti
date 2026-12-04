(()=>{
'use strict';
const $=id=>document.getElementById(id), storageKey='spoti.ai.chats.v1';
let chats=[],active=null,historyOpen=false,storageFailed=false;
const pending=new Set(),errors=new Map();
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
try{const stored=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(stored))chats=stored.filter(c=>c&&typeof c.id==='string'&&typeof c.title==='string'&&Array.isArray(c.messages)).map(c=>({...c,messages:c.messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string')}));}catch{storageFailed=true;}
const current=()=>chats.find(c=>c.id===active);
function save(){try{localStorage.setItem(storageKey,JSON.stringify(chats));storageFailed=false;}catch{storageFailed=true;}}
function make(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function newChat(){active=null;$('ai-input').value='';render();$('ai-input').focus();}
function renderHistory(){const list=$('ai-history-list');list.replaceChildren();if(!chats.length){list.append(make('div','ai-note','Nenhuma conversa salva.'));return;}
for(const c of [...chats].sort((a,b)=>(b.updated||0)-(a.updated||0))){
const row=make('div','ai-history-row'),sel=make('button','ai-select'+(active===c.id?' active':''),c.title),del=make('button','ai-delete','×');sel.type=del.type='button';sel.title=c.title;del.setAttribute('aria-label','Excluir '+c.title);
sel.addEventListener('click',()=>{active=c.id;$('ai-input').value='';render();});
del.addEventListener('click',()=>{if(!confirm('Excluir esta conversa do navegador?'))return;chats=chats.filter(x=>x.id!==c.id);errors.delete(c.id);if(active===c.id)active=null;save();render();});row.append(sel,del);list.append(row);
}}
function render(){const c=current(),box=$('ai-messages');box.replaceChildren();if(!c||!c.messages.length){const empty=make('div','ai-empty');empty.append(make('span','','✦'),make('strong','','Como posso ajudar?'),make('div','','Converse sobre música, ideias, estudos ou outros assuntos.'));box.append(empty);}else{for(const m of c.messages){const node=make('div','ai-message '+m.role);if(m.role==='assistant')node.append(make('div','ai-role','✦ Spoti AI'));node.append(make('div','',m.content));box.append(node);}if(pending.has(c.id)){const node=make('div','ai-message assistant');node.append(make('div','ai-role','✦ Spoti AI'),make('div','','Pensando…'));box.append(node);}}
$('ai-send').disabled=!!(c&&pending.has(c.id));$('ai-feedback').textContent=[c&&errors.get(c.id),storageFailed?'O navegador não conseguiu salvar o histórico.'].filter(Boolean).join(' ');renderHistory();box.scrollTop=box.scrollHeight;
}
function openPanel(open){$('ai-panel').hidden=!open;document.body.classList.toggle('ai-open',open);$('ai-toggle').setAttribute('aria-expanded',String(open));$('ai-toggle').setAttribute('aria-label',open?'Fechar agente de IA':'Abrir agente de IA');if(open){render();$('ai-input').focus();}else $('ai-toggle').focus();}
$('ai-toggle').addEventListener('click',()=>openPanel($('ai-panel').hidden));$('ai-close').addEventListener('click',()=>openPanel(false));$('ai-new').addEventListener('click',newChat);
$('ai-history-toggle').addEventListener('click',()=>{historyOpen=!historyOpen;$('ai-history').hidden=!historyOpen;$('ai-history-toggle').setAttribute('aria-expanded',String(historyOpen));renderHistory();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ai-panel').hidden)openPanel(false);});
$('ai-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!$('ai-send').disabled)$('ai-form').requestSubmit();}});
$('ai-form').addEventListener('submit',async e=>{e.preventDefault();const input=$('ai-input'),content=input.value.trim();if(!content)return;let c=current();if(c&&pending.has(c.id))return;if(!c){c={id:uid(),title:content.replace(/\s+/g,' ').slice(0,55),messages:[],updated:Date.now()};chats.push(c);active=c.id;}
const id=c.id;c.messages.push({role:'user',content});c.updated=Date.now();errors.delete(id);pending.add(id);input.value='';save();render();
try{const recent=[];let size=0;for(const m of [...c.messages].reverse().slice(0,16)){if(size+m.content.length>4500)break;recent.unshift(m);size+=m.content.length;}
const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:recent}),signal:AbortSignal.timeout(65000)});let d;try{d=await r.json();}catch{throw Error('Resposta inesperada do servidor (HTTP '+r.status+').');}if(!r.ok||typeof d.reply!=='string')throw Error(d.error||'Não foi possível obter uma resposta.');
const target=chats.find(x=>x.id===id);if(target){target.messages.push({role:'assistant',content:d.reply});target.updated=Date.now();save();}
}catch(err){if(chats.some(x=>x.id===id))errors.set(id,err.name==='TimeoutError'?'O tempo de resposta foi excedido. Envie outra mensagem para tentar novamente.':err.message||'Falha na conexão.');}finally{pending.delete(id);render();}
});
render();
})();