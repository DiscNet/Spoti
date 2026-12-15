/* PNG export: keep the actual download link alive, with a generation token
   so a slow encoder never publishes an obsolete edit. */
export function createPngExporter({canvas,link,status,button,urls=URL}){
 let revision=0,pending=null,ready=null,requested=false;
 const label=button.querySelector('[data-png-label]');
 function report(text){status.textContent=text}
 function release(){
  if(ready){urls.revokeObjectURL(ready.url);ready=null}
  link.removeAttribute('href');link.hidden=true;
 }
 function invalidate(){
  revision++;pending=null;requested=false;release();
  button.removeAttribute('aria-busy');if(label)label.textContent='Exportar PNG';
 }
 function fail(token){
  if(token!==revision)return;
  pending=null;requested=false;button.removeAttribute('aria-busy');
  if(label)label.textContent='Exportar PNG';
  report('Não foi possível gerar o PNG. Tente exportar novamente.');
 }
 function prepare(name){
  if(ready||pending!==null)return;
  const token=revision;pending=token;
  function complete(blob){
   if(token!==revision||pending!==token)return;
   if(!blob||!blob.size){fail(token);return}
   try{
    const url=urls.createObjectURL(blob);ready={url,name};pending=null;
    link.href=url;link.download=name;
    if(requested)deliver();
   }catch{fail(token)}
  }
  function fallback(){
   if(token!==revision||pending!==token)return;
   try{
    const data=canvas.toDataURL('image/png');
    if(!data.startsWith('data:image/png;base64,'))throw Error('PNG inválido');
    const bytes=atob(data.split(',')[1]),buffer=new Uint8Array(bytes.length);
    for(let i=0;i<bytes.length;i++)buffer[i]=bytes.charCodeAt(i);
    complete(new Blob([buffer],{type:'image/png'}));
   }catch{fail(token)}
  }
  try{
   if(typeof canvas.toBlob!=='function'){fallback();return}
   canvas.toBlob(blob=>{if(blob&&blob.size)complete(blob);else fallback()},'image/png');
  }catch{fallback()}
 }
 function deliver(){
  if(!ready)return;
  requested=false;button.removeAttribute('aria-busy');if(label)label.textContent='Exportar PNG';
  link.hidden=false;
  report('PNG pronto. Se o download não iniciar, toque em Baixar PNG.');
  // A real, connected anchor also remains available for a fresh trusted tap.
  try{link.click()}catch{/* Keep the real link available. */}
 }
 function request(name){
  requested=true;button.setAttribute('aria-busy','true');
  if(label)label.textContent='Gerando PNG…';
  report('Gerando arquivo PNG…');
  if(ready){deliver();return}
  prepare(name);
 }
 return {invalidate,prepare,request};
}
