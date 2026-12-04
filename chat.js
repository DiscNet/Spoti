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

function markdown(source){
 const root=make('div','ai-markdown');
 function inline(parent,text,depth=0){
  if(depth>8){parent.append(document.createTextNode(text));return;}
  const rx=/(\x60+)([^\n]*?)\1|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(\*\*|__|~~)(.+?)\5|(\*|_)([^\n]+?)\7|(https?:\/\/[^\s<>\x60]+)/g;
  let last=0,m;
  while((m=rx.exec(text))){
   parent.append(document.createTextNode(text.slice(last,m.index)));last=rx.lastIndex;
   if(m[1]){parent.append(make('code','',m[2]));continue;}
   if(m[3]||m[9]){
    const url=m[4]||m[9].replace(/[.,;!?]+$/,'');
    try{const u=new URL(url);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error();const a=make('a','',m[3]||url);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);if(!m[3])parent.append(document.createTextNode(m[9].slice(url.length)));}catch{parent.append(document.createTextNode(m[0]));}continue;
   }
   const n=make(m[5]?(m[5]==='~~'?'del':'strong'):'em');inline(n,m[6]||m[8],depth+1);parent.append(n);
  }
  parent.append(document.createTextNode(text.slice(last)));
 }
 const lines=String(source).replace(/\r\n?/g,'\n').split('\n');
 const fence=/^\s*(\x60{3,}|~{3,})\s*([\w+-]*)\s*$/,heading=/^\s{0,3}(#{1,6})\s+(.+)$/,list=/^\s{0,3}([-+*]|\d+[.)])\s+(.+)$/,rule=/^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/,quote=/^\s{0,3}>\s?/;
 const cells=s=>s.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
 const isTable=i=>lines[i]?.includes('|')&&lines[i+1]?.includes('|')&&cells(lines[i+1]).every(x=>/^:?-{3,}:?$/.test(x))&&cells(lines[i]).length===cells(lines[i+1]).length;
 const special=i=>fence.test(lines[i])||heading.test(lines[i])||list.test(lines[i])||rule.test(lines[i])||quote.test(lines[i])||isTable(i);
 for(let i=0;i<lines.length;){
  const s=lines[i];if(!s.trim()){i++;continue;}let m;
  if((m=s.match(fence))){
   const mark=m[1],lang=m[2],body=[];i++;
   while(i<lines.length&&!new RegExp('^\\s*'+mark[0]+'{'+mark.length+',}\\s*$').test(lines[i]))body.push(lines[i++]);
   if(i<lines.length)i++;
   const wrap=make('div','ai-code-block'),bar=make('div','ai-code-bar'),copy=make('button','ai-copy','Copiar');copy.type='button';bar.append(make('span','',lang||'Código'),copy);
   const code=make('code','',body.join('\n')),pre=make('pre');pre.append(code);wrap.append(bar,pre);root.append(wrap);
   copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(code.textContent);copy.textContent='Copiado';setTimeout(()=>copy.textContent='Copiar',1500);}catch{copy.textContent='Não copiado';}});continue;
  }
  if((m=s.match(heading))){const n=make('h'+m[1].length);inline(n,m[2].replace(/\s+#+\s*$/,''));root.append(n);i++;continue;}
  if(rule.test(s)){root.append(make('hr'));i++;continue;}
  if(isTable(i)){
   const cols=cells(s),table=make('table'),thead=make('thead'),tr=make('tr');for(const t of cols){const th=make('th');inline(th,t);tr.append(th);}thead.append(tr);table.append(thead);i+=2;const tbody=make('tbody');
   while(i<lines.length&&lines[i].trim()&&lines[i].includes('|')&&cells(lines[i]).length===cols.length){const row=make('tr');for(const t of cells(lines[i++])){const td=make('td');inline(td,t);row.append(td);}tbody.append(row);}table.append(tbody);const wrap=make('div','ai-table-wrap');wrap.append(table);root.append(wrap);continue;
  }
  if((m=s.match(list))){const ordered=/^\d/.test(m[1]),n=make(ordered?'ol':'ul');if(ordered)n.start=parseInt(m[1],10);while(i<lines.length&&(m=lines[i].match(list))&&/^\d/.test(m[1])===ordered){const li=make('li');inline(li,m[2]);n.append(li);i++;}root.append(n);continue;}
  if(quote.test(s)){const n=make('blockquote');let first=true;while(i<lines.length&&quote.test(lines[i])){if(!first)n.append(make('br'));inline(n,lines[i++].replace(quote,''));first=false;}root.append(n);continue;}
  const p=make('p');inline(p,s);i++;while(i<lines.length&&lines[i].trim()&&!special(i)){p.append(make('br'));inline(p,lines[i++]);}root.append(p);
 }
 return root;
}

function newChat(){active=null;$('ai-input').value='';render();$('ai-input').focus();}
function renderHistory(){const list=$('ai-history-list');list.replaceChildren();if(!chats.length){list.append(make('div','ai-note','Nenhuma conversa salva.'));return;}
for(const c of [...chats].sort((a,b)=>(b.updated||0)-(a.updated||0))){
const row=make('div','ai-history-row'),sel=make('button','ai-select'+(active===c.id?' active':''),c.title),del=make('button','ai-delete','×');sel.type=del.type='button';sel.title=c.title;del.setAttribute('aria-label','Excluir '+c.title);
sel.addEventListener('click',()=>{active=c.id;$('ai-input').value='';render();});
del.addEventListener('click',()=>{if(!confirm('Excluir esta conversa do navegador?'))return;chats=chats.filter(x=>x.id!==c.id);errors.delete(c.id);if(active===c.id)active=null;save();render();});row.append(sel,del);list.append(row);
}}
function render(){const c=current(),box=$('ai-messages');box.replaceChildren();if(!c||!c.messages.length){const empty=make('div','ai-empty');empty.append(make('span','','✦'),make('strong','','Como posso ajudar?'),make('div','','Converse sobre música, ideias, estudos ou outros assuntos.'));box.append(empty);}else{for(const m of c.messages){const node=make('div','ai-message '+m.role);if(m.role==='assistant')node.append(make('div','ai-role','✦ Spoti AI'));node.append(markdown(m.content));box.append(node);}if(pending.has(c.id)){const node=make('div','ai-message assistant');node.append(make('div','ai-role','✦ Spoti AI'),make('div','','Pensando…'));box.append(node);}}
$('ai-send').disabled=!!(c&&pending.has(c.id));$('ai-feedback').textContent=[c&&errors.get(c.id),storageFailed?'O navegador não conseguiu salvar o histórico.':''].filter(Boolean).join(' ');renderHistory();box.scrollTop=box.scrollHeight;
}
const panel=$('ai-panel');
panel.addEventListener('toggle',e=>{
const open=e.newState==='open';
$('ai-toggle').setAttribute('aria-expanded',String(open));
$('ai-toggle').setAttribute('aria-label',open?'Fechar agente de IA':'Abrir agente de IA');
if(open){render();}else{$('ai-toggle').focus();}
});
$('ai-new').addEventListener('click',newChat);
$('ai-history-toggle').addEventListener('click',()=>{historyOpen=!historyOpen;$('ai-history').hidden=!historyOpen;$('ai-history-toggle').setAttribute('aria-expanded',String(historyOpen));renderHistory();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.matches(':popover-open'))panel.hidePopover();});
$('ai-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!$('ai-send').disabled)$('ai-form').requestSubmit();}});
$('ai-form').addEventListener('submit',async e=>{e.preventDefault();const input=$('ai-input'),content=input.value.trim();if(!content)return;let c=current();if(c&&pending.has(c.id))return;if(!c){c={id:uid(),title:content.replace(/\s+/g,' ').slice(0,55),messages:[],updated:Date.now()};chats.push(c);active=c.id;}
const id=c.id;c.messages.push({role:'user',content});c.updated=Date.now();errors.delete(id);pending.add(id);input.value='';save();render();
try{const recent=[];let size=0;for(const m of [...c.messages].reverse().slice(0,16)){if(size+m.content.length>4500)break;recent.unshift(m);size+=m.content.length;}
const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:recent}),signal:AbortSignal.timeout(65000)});let d;try{d=await r.json();}catch{throw Error('Resposta inesperada do servidor (HTTP '+r.status+').');}if(!r.ok||typeof d.reply!=='string')throw Error(d.error||'Não foi possível obter uma resposta.');
const target=chats.find(x=>x.id===id);if(target){target.messages.push({role:'assistant',content:d.reply});target.updated=Date.now();save();}
}catch(err){if(chats.some(x=>x.id===id))errors.set(id,err.name==='TimeoutError'?'O tempo de resposta foi excedido. Envie outra mensagem para tentar novamente.':err.message||'Falha na conexão.');}finally{pending.delete(id);render();}
});
render();
$('ai-input').disabled=false;
})();