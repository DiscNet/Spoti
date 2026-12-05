// Shared Tokito HTTP client. Retry transient upstream failures only.
const transient = new Set([500, 502, 503, 504]);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function tokitoFetch(endpoint, accept, options = {}) {
  const fetcher = options.fetcher || fetch;
  const sleep = options.sleep || wait;
  const now = options.now || Date.now;
  const deadline = now() + Math.min(110000, Math.max(5000, options.timeoutMs || 50000));
  for (let attempt = 1; attempt <= 3; attempt++) {
    const remaining = deadline - now();
    if (remaining <= 0) throw new DOMException('Tempo excedido', 'TimeoutError');
    let response;
    try {
      response = await fetcher(endpoint, {
        headers: { Accept: accept, 'User-Agent': 'Spoti/1.0 (+https://github.com/DiscNet/Spoti)' },
        redirect: 'error',
        signal: AbortSignal.timeout(remaining)
      });
    } catch (error) {
      // Retry network interruption/timeouts, not an explicit HTTP refusal.
      const network = error?.name === 'TimeoutError' || ['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','UND_ERR_HEADERS_TIMEOUT'].includes(error?.cause?.code);
      const delay = 1200 * attempt;
      if (!network || attempt === 3 || deadline - now() < delay + 5000) throw error;
      console.warn('Tokito transient connection failure; retrying', {name:error?.name,attempt});
      await sleep(delay);
      continue;
    }
    const challenge = response.headers.get('cf-mitigated') === 'challenge';
    if (attempt === 3 || challenge || !transient.has(response.status)) return response;
    const retryAfter = response.headers.get('retry-after');
    let delay = 1200 * attempt;
    if (retryAfter !== null) {
      const seconds = Number(retryAfter);
      delay = Number.isFinite(seconds) ? Math.max(delay, seconds * 1000) : Math.max(delay, Date.parse(retryAfter) - now());
    }
    if (!Number.isFinite(delay) || delay > 5000 || deadline - now() < delay + 5000) return response;
    console.warn('Tokito transient failure; retrying', {status: response.status, attempt});
    try { await response.body?.cancel(); } catch {}
    await sleep(delay);
  }
}
