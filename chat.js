(()=>{
'use strict';
const $=id=>document.getElementById(id), storageKey='spoti.ai.chats.v1';
let chats=[],active=null,historyOpen=false,storageFailed=false;
const pending=new Map(),errors=new Map(),actionCards=new Map();
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
try{const stored=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(stored))chats=stored.filter(c=>c&&typeof c.id==='string'&&typeof c.title==='string'&&Array.isArray(c.messages)).map(c=>({...c,messages:c.messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string')}));}catch{storageFailed=true;}
const current=()=>chats.find(c=>c.id===active);
function save(){try{localStorage.setItem(storageKey,JSON.stringify(chats));storageFailed=false;}catch{storageFailed=true;}}
function make(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}

function normalizeMarkdown(source){
 const lines=String(source).replace(/\r\n?/g,'\n').split('\n'),out=[];
 let wrapper=null,code=null;
 const opening=/^\s{0,3}(\x60{3,}|~{3,})[ \t]*([\w+-]*)[ \t]*$/;
 const closes=(mark,line)=>new RegExp('^\\s{0,3}'+mark[0]+'{'+mark.length+',}[ \\t]*$').test(line);
 for(const line of lines){
  if(code){out.push(line);if(closes(code,line))code=null;continue;}
  const m=line.match(opening);
  if(wrapper&&closes(wrapper,line)){wrapper=null;continue;}
  if(m&&!wrapper&&/^(markdown|md)$/i.test(m[2])){wrapper=m[1];continue;}
  if(m){code=m[1];out.push(line);continue;}
  out.push(line);
 }
 return out.join('\n');
}

function markdown(source){
 const root=make('div','ai-markdown');
 function inline(parent,text,depth=0){
  if(depth>8){parent.append(document.createTextNode(text));return;}
  const plain=s=>s.replace(/&(?:#x20|#32|nbsp);/gi,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  function safeUrl(raw){try{const u=new URL(plain(raw));if(u.protocol!=='https:'&&u.protocol!=='http:')return null;if(u.username||u.password)return null;return u.href;}catch{return null;}}
  function addImage(alt,raw,caption,original){
   const url=safeUrl(raw);if(!url||!url.startsWith('https://')){parent.append(document.createTextNode(original));return;}
   const label=plain(alt)||'Imagem',wrap=make('span','ai-image'),img=make('img'),cap=make('span','ai-image-caption',plain(caption||alt));
   img.alt=label;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
   img.addEventListener('error',()=>{img.replaceWith(make('span','ai-image-error','Imagem indisponível: '+label));},{once:true});
   wrap.append(img);if(cap.textContent)wrap.append(cap);parent.append(wrap);img.src=url;
  }
  const rx=/(?<codeMark>\x60+)(?<codeText>[^\n]*?)\k<codeMark>|!\[(?<wrappedAlt>[^\]\n]*)\]\\?\(\[https?:\/\/[^\]\s]+\]\((?<wrappedUrl>https?:\/\/[^\s)]+)\)(?:\s+"(?<wrappedTitle>[^"\n]*)")?\\?\)|!\[(?<alt>[^\]\n]*)\]\\?\((?<imageUrl>https?:\/\/[^\s)]+)(?:\s+"(?<imageTitle>[^"\n]*)")?\\?\)|\[(?<linkText>[^\]\n]+)\]\((?<linkUrl>https?:\/\/[^\s)]+)(?:\s+"(?<linkTitle>[^"\n]*)")?\)|(?<strongMark>\*\*|__|~~)(?<strongText>.+?)\k<strongMark>|(?<emMark>\*|_)(?<emText>[^\n]+?)\k<emMark>|(?<bareUrl>https?:\/\/[^\s<>\x60]+)/g;
  let last=0,m;
  while((m=rx.exec(text))){
   const g=m.groups;parent.append(document.createTextNode(plain(text.slice(last,m.index))));last=rx.lastIndex;
   if(g.codeMark){parent.append(make('code','',g.codeText));continue;}
   if(g.imageUrl||g.wrappedUrl){addImage(g.alt??g.wrappedAlt,g.imageUrl||g.wrappedUrl,g.imageTitle??g.wrappedTitle,m[0]);continue;}
   if(g.linkUrl||g.bareUrl){
    const raw=g.linkUrl||g.bareUrl.replace(/[.,;!?]+$/,''),url=safeUrl(raw);
    if(!url){parent.append(document.createTextNode(m[0]));continue;}
    const a=make('a','',plain(g.linkText||raw));a.href=url;a.target='_blank';a.rel='noopener noreferrer';if(g.linkTitle)a.title=plain(g.linkTitle);parent.append(a);if(g.bareUrl)parent.append(document.createTextNode(g.bareUrl.slice(raw.length)));continue;
   }
   const n=make(g.strongMark?(g.strongMark==='~~'?'del':'strong'):'em');inline(n,g.strongText||g.emText,depth+1);parent.append(n);
  }
  parent.append(document.createTextNode(plain(text.slice(last))));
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
del.addEventListener('click',()=>{if(!confirm('Excluir esta conversa do navegador?'))return;chats=chats.filter(x=>x.id!==c.id);errors.delete(c.id);actionCards.delete(c.id);if(active===c.id)active=null;save();render();});row.append(sel,del);list.append(row);
}}
let renderedChat;
function render(){const c=current(),box=$('ai-messages');
const previousTop=box.scrollTop;
const follow=renderedChat!==active || box.scrollHeight-box.clientHeight-previousTop<80;
renderedChat=active;
box.replaceChildren();if(!c||!c.messages.length){const empty=make('div','ai-empty');const mark=$('ai-panel').querySelector('.brand-mark').cloneNode(true);mark.setAttribute('aria-hidden','true');empty.append(mark,make('strong','','Como posso ajudar?'));const suggestions=make('div','ai-suggestions');for(const prompt of ['Abra o Instagram','Extraia o áudio','Abra o Spotify']){const b=make('button','ai-suggestion',prompt);b.type='button';b.addEventListener('click',()=>{$('ai-input').value=prompt;$('ai-form').requestSubmit();});suggestions.append(b);}empty.append(suggestions);box.append(empty);}else{for(const m of c.messages){const node=make('div','ai-message '+m.role);if(m.role==='assistant')node.append(make('div','ai-role','Spoti AI'));node.append(markdown(m.role==='assistant'?normalizeMarkdown(m.content):m.content));const p=actionCards.get(c.id);if(p?.message===m){const row=make('div','ai-action-row'),b=make('button','ai-action-button',p.done?'Ação solicitada':p.action.label+' →');b.type='button';b.disabled=!!p.done;const note=make('div','ai-action-note',p.note||'');b.addEventListener('click',()=>{try{p.note=window.SpotiAgent.run(p.action,p.snapshot);p.done=true;if(matchMedia('(max-width: 60rem)').matches&&['navigate','prepare','extract'].includes(p.action.id))panel.hidePopover();}catch(error){p.note=error.message||'Ação indisponível.';}render();});row.append(b,note);node.append(row);}box.append(node);}if(pending.has(c.id)){const node=make('div','ai-message assistant');node.append(make('div','ai-role','Spoti AI'),make('div','',pending.get(c.id)));box.append(node);}}
const failure=c&&errors.get(c.id);
$('ai-retry').hidden=!failure||failure.allowManualRetry===false;
$('ai-send').disabled=!!(c&&pending.has(c.id));$('ai-feedback').textContent=[failure?.message,storageFailed?'O navegador não conseguiu salvar o histórico.':''].filter(Boolean).join(' ');renderHistory();box.scrollTop=follow?box.scrollHeight:previousTop;
}
const panel=$('ai-panel');
const narrowPanel=matchMedia('(max-width: 60rem)');
function syncPanel() {
  const open=panel.matches(':popover-open');
  const modal=open && narrowPanel.matches;
  $('site-content').inert=modal;
  panel.setAttribute('role',modal?'dialog':'complementary');
  if(modal)panel.setAttribute('aria-modal','true');
  else panel.removeAttribute('aria-modal');
  $('ai-toggle').setAttribute('aria-expanded',String(open));
  $('ai-toggle').setAttribute('aria-label',open?'Fechar Spoti AI':'Abrir Spoti AI');
  if(modal && !panel.contains(document.activeElement))$('ai-close').focus();
}
narrowPanel.addEventListener('change',syncPanel);
panel.addEventListener('toggle', e=>{
  syncPanel();
  if(e.newState==='open'){
    render();
    $('ai-close').focus();
  }else $('ai-toggle').focus();
});
panel.addEventListener('keydown',e=>{
  if(e.key!=='Tab' || !panel.hasAttribute('aria-modal'))return;
  const controls=[...panel.querySelectorAll('button:not(:disabled),summary,textarea:not(:disabled),a[href]')].filter(n=>n.getClientRects().length);
  const first=controls[0],last=controls.at(-1);
  if(e.shiftKey && document.activeElement===first){e.preventDefault();last?.focus();}
  else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
});
$('ai-new').addEventListener('click',newChat);
$('ai-history-toggle').addEventListener('click',()=>{historyOpen=!historyOpen;$('ai-history').hidden=!historyOpen;$('ai-history-toggle').setAttribute('aria-expanded',String(historyOpen));renderHistory();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.matches(':popover-open'))panel.hidePopover();});
$('ai-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!$('ai-send').disabled)$('ai-form').requestSubmit();}});
async function requestReply(chat) {
  const id = chat.id;
  if (pending.has(id)) return;
  errors.delete(id);
  actionCards.delete(id);
  const proposal=window.SpotiAgent?.plan(chat.messages.at(-1)?.content);
  if(proposal){const message={role:'assistant',content:proposal.reply};chat.messages.push(message);chat.updated=Date.now();if(proposal.id)actionCards.set(id,{message,action:proposal,snapshot:window.SpotiAgent.capture(proposal)});save();render();return;}
  pending.set(id, 'Pensando…');
  render();
  try {
    const messages = [];
    let size = 0;
    for (const message of chat.messages.slice(-16).reverse()) {
      if (size + message.content.length > 4500) break;
      messages.unshift(message);
      size += message.content.length;
    }
    const data = await postSpotiRequest('/api/chat', {messages,siteContext:window.SpotiAgent?.context()}, () => {
      pending.set(id, 'Pensando…');
      if (active === id) render();
    }, {consume: async response => {
      const data=await response.json();
      if(typeof data?.reply!=='string'||!data.reply.trim())throw Object.assign(new Error('A IA retornou uma resposta vazia.'),{retryable:true});
      return data;
    }});
    if (chats.includes(chat)) {
      chat.messages.push({role: 'assistant', content: data.reply});
      chat.updated = Date.now();
      save();
    }
  } catch (error) {
    if (chats.includes(chat)) errors.set(id, error);
  } finally {
    pending.delete(id);
    render();
  }
}

$('ai-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('ai-input');
  const content = input.value.trim();
  let chat = current();
  if (!content || (chat && pending.has(chat.id))) return;
  if (!chat) {
    chat = {id: uid(), title: content.replace(/\s+/g, ' ').slice(0, 55), messages: [], updated: Date.now()};
    chats.push(chat);
    active = chat.id;
  }
  chat.messages.push({role: 'user', content});
  chat.updated = Date.now();
  input.value = '';
  save();
  requestReply(chat);
});
$('ai-retry').addEventListener('click', () => {
  const chat = current();
  if (chat && errors.has(chat.id)) requestReply(chat);
});
render();
$('ai-input').disabled=false;
})();
