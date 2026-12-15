/* Prepare a single PNG locally. Only a real user tap on a native anchor
   starts a download; encoder completion never triggers a synthetic click. */
export function createPngExporter({canvas,link,preview,status,button,urls=URL}){
 let revision=0,pending=null,ready=null,requested=false;
 const label=button.querySelector('[data-png-label]');
 function report(text){status.textContent=text}
 function release(){
  if(ready){urls.revokeObjectURL(ready.url);ready=null}
  link.removeAttribute('href');link.hidden=true;
  if(preview){preview.removeAttribute('href');preview.hidden=true}
  button.hidden=false;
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
    link.href=url;link.download=name;if(preview)preview.href=url;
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
  link.hidden=false;button.hidden=true;if(preview)preview.hidden=false;
  report('PNG pronto. Toque em Baixar PNG.');
  // No click(), window.open(), navigation or download from an async callback.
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
