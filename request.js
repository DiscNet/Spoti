// The API already retries transient upstream 5xx responses. Replay a refused
// request or a lost browser connection once, using the exact original payload.
async function postSpotiRequest(endpoint, payload, onRetry) {
  const body = JSON.stringify(payload);
  for (let attempt = 1; ; attempt++) {
    let response;
    let failure;
    let retryable = false;
    let delay = 1500;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(65000)
      });
    } catch (error) {
      retryable = error instanceof TypeError || error.name === 'TimeoutError';
      failure = new Error(error.name === 'TimeoutError'
        ? 'O serviço demorou demais para responder.'
        : 'Não foi possível conectar ao serviço.');
    }

    if (response) {
      if (response.ok) return response;
      const details = await response.json().catch(() => null);
      failure = new Error(details?.error || 'Não foi possível concluir a solicitação agora.');
      failure.allowManualRetry = ![400, 405, 413, 422].includes(response.status);
      retryable = details?.upstreamStatus === 403;
      const after = response.headers.get('Retry-After');
      if (after) {
        const ms = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now();
        if (!Number.isNaN(ms)) delay = Math.max(delay, ms);
      }
    }

    if (attempt >= 2 || !retryable || delay > 10000) throw failure;
    onRetry();
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}
