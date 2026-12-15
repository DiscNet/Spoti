/* One explicit tap requests exactly one PNG download. Encoding and the
   native anchor activation stay in the original user gesture. */
export function createPngExporter({canvas,link,status,button,urls=URL,defer=fn=>setTimeout(fn,60000)}){
 let ready=null;
 const label=button.querySelector('[data-png-label]');
 function report(text){status.textContent=text}
 function invalidate(){
  if(ready){
   const url=ready.url;
   ready=null;
   // Allow the browser to finish consuming the previous download.
   defer(()=>urls.revokeObjectURL(url));
  }
  link.removeAttribute('href');
  link.hidden=true;
  button.removeAttribute('aria-busy');
  if(label)label.textContent='Exportar PNG';
 }
 function request(name){
  button.setAttribute('aria-busy','true');
  try{
   if(!ready){
    // Do not await toBlob: the browser may lose the original user activation.
    const data=canvas.toDataURL('image/png');
    if(!data.startsWith('data:image/png;base64,'))throw Error('PNG inválido');
    const bytes=atob(data.slice('data:image/png;base64,'.length));
    if(!bytes.length)throw Error('PNG vazio');
    const buffer=new Uint8Array(bytes.length);
    for(let i=0;i<bytes.length;i++)buffer[i]=bytes.charCodeAt(i);
    ready={url:urls.createObjectURL(new Blob([buffer],{type:'image/png'}))};
   }
   link.href=ready.url;
   link.download=name;
   link.click();
   report('Download do PNG solicitado.');
   return true;
  }catch{
   invalidate();
   report('Não foi possível gerar o PNG. Tente exportar novamente.');
   return false;
  }finally{
   button.removeAttribute('aria-busy');
   if(label)label.textContent='Exportar PNG';
  }
 }
 return {invalidate,request};
}
