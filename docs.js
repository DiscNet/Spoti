const $=id=>document.getElementById(id);
const form=$('brat-form'),text=$('brat-text'),count=$('brat-count'),urlField=$('brat-url'),curl=$('brat-curl'),submit=$('brat-submit'),preview=$('brat-preview'),placeholder=$('brat-placeholder'),status=$('brat-status'),http=$('brat-http'),meta=$('brat-meta'),download=$('brat-download');
const apiKey=$('brat-api-key');
let objectUrl=null,running=false;
function endpoint(){
 const u=new URL('/api/brat',location.origin);
 u.searchParams.set('text',text.value.trim());u.searchParams.set('background',form.querySelector('[name=background]:checked').value);return u;
}
function sync(){const u=endpoint();urlField.value=u.href;curl.textContent="curl '"+u.href.replace(/'/g,'%27')+"'"+(apiKey.value.trim()?" -H \"X-API-Key: $VIMO_API_KEY\"":"")+" -o brat.png";count.textContent=Array.from(text.value).length+' / 240';submit.disabled=running||!text.value.trim()}
function report(value,error=false){status.textContent=value;status.dataset.error=String(error)}
async function copy(value,field){try{await navigator.clipboard.writeText(value);report('Copiado.')}catch{if(field){field.focus();field.select();report('Selecione e copie o endereço manualmente.')}else report('Selecione o exemplo e copie manualmente.')}}
form.addEventListener('input',sync);form.addEventListener('change',sync);
$('brat-copy').addEventListener('click',()=>copy(urlField.value,urlField));$('brat-copy-curl').addEventListener('click',()=>copy(curl.textContent));
form.addEventListener('submit',async e=>{
 e.preventDefault();if(running||!text.value.trim())return;
 running=true;sync();http.textContent='...';report('Gerando imagem…');const u=endpoint(),started=performance.now();
 try{
  const key=apiKey.value.trim();
  const response=await fetch(u,{headers:key?{'X-API-Key':key}:{},cache:'no-store',signal:AbortSignal.timeout(15000)});
  http.textContent='HTTP '+response.status;
  if(!response.ok){const data=await response.json().catch(()=>({}));throw Error(data.error||'Não foi possível gerar a imagem.')}
  if(response.headers.get('content-type')?.split(';')[0]!=='image/png')throw Error('A API não retornou PNG.');
  const blob=await response.blob();if(!blob.size||blob.size>4*1024*1024)throw Error('Resposta inválida.');
  const next=URL.createObjectURL(blob);let dimensions;try{const img=new Image();img.src=next;await img.decode();dimensions=img.naturalWidth+' × '+img.naturalHeight}catch{URL.revokeObjectURL(next);throw Error('Não foi possível abrir o PNG.')}
  if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=next;preview.src=next;preview.hidden=false;placeholder.hidden=true;download.href=next;download.hidden=false;
  meta.textContent=dimensions+' · '+(blob.size/1024).toFixed(1)+' KiB · '+Math.round(performance.now()-started)+' ms';report('Imagem gerada com sucesso.');
 }catch(error){report(error.message||'Falha na requisição.',true);if(http.textContent==='...')http.textContent='ERRO'}
 finally{running=false;sync()}
});
window.addEventListener('pagehide',e=>{apiKey.value='';if(!e.persisted&&objectUrl)URL.revokeObjectURL(objectUrl)});
sync();
