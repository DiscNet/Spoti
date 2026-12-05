// Shared request and response-body retry policy for every tool.
async function postSpotiRequest(endpoint, payload, onRetry, options = {}) {
 const body=JSON.stringify(payload);
 const transient=new Set([408,425,500,502,503,504]);
 for(let attempt=1;attempt<=2;attempt++){
  let response,failure,retryable=false,delay=1500*attempt;
  try{
   response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(options.timeoutMs||65000)});
  }catch(error){
   retryable=error instanceof TypeError||['TimeoutError','AbortError'].includes(error.name);
   failure=new Error(error.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível conectar ao serviço.');
  }
  if(response){
   if(response.ok){
    if(!options.consume)return response;
    try{return await options.consume(response);}
    catch(error){
     failure=error;
     retryable=error.retryable===true||error instanceof TypeError||['TimeoutError','AbortError','SyntaxError'].includes(error.name);
    }
   }else{
    const details=await response.json().catch(()=>null);
    failure=new Error(details?.error||'Não foi possível concluir a solicitação agora.');
    failure.invalid=[400,413,422].includes(response.status);
    const blocked=[401,403,429].includes(response.status)||[401,403,429].includes(details?.upstreamStatus)||details?.challenge===true;
    failure.allowManualRetry=!failure.invalid&&!blocked&&response.status!==405;
    // Upstream HTTP failures have already been handled by the server.
    // Retry temporary gateway/connection/response failures, even with a JSON message.
    retryable=!blocked&&!details?.upstreamStatus&&details?.retryable!==false&&transient.has(response.status);
    const after=response.headers.get('Retry-After');
    if(after){const ms=/^\d+$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now();if(Number.isFinite(ms))delay=Math.max(delay,ms);}
   }
  }
  if(attempt===2||!retryable||delay>10000)throw failure;
  try{await response?.body?.cancel();}catch{}
  onRetry?.();
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
}
