import { tokitoFetch } from '../lib/tokito.js';

const endpoint = 'https://api.okarunsystem.com.br/api/dl/spotify';
const audioFields = ['url_audio_mp3', 'download', 'downloadUrl', 'download_url', 'downloadLink', 'download_link', 'mp3', 'mp3Url', 'mp3_url', 'audio', 'audioUrl', 'audio_url', 'streamUrl', 'stream_url'];
const containerFields = ['result', 'data', 'results', 'items', 'tracks', 'track', 'song', 'songs', 'downloads', 'files'];

function safeAudio(value, key) {
  if (typeof value !== 'string' || value.includes(key)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password ||
        /(^|\.)spotify\.com$/i.test(url.hostname) || url.searchParams.has('apikey') ||
        url.searchParams.has('api_key') || /\.(?:png|jpe?g|webp|gif|svg|avif)(?:$)/i.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}

export function normalizeSpotifyResponse(data, key) {
  const queue = [{ value: data, title: '', depth: 0 }];
  const visited = new Set();
  let fallback;
  while (queue.length && visited.size < 100) {
    const { value, title, depth } = queue.shift();
    if (!value || depth > 7) continue;
    if (typeof value === 'string') {
      const audio = safeAudio(value, key);
      if (audio && !fallback) fallback = { audio, title: title || 'Faixa preparada' };
      continue;
    }
    if (typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 20)) queue.push({ value: item, title, depth: depth + 1 });
      continue;
    }
    const name = [value.name_music, value.title, value.name, value.track?.name, value.track?.title, title]
      .find(v => typeof v === 'string' && v.trim())?.slice(0, 180) || '';
    for (const field of audioFields) {
      const candidate = value[field];
      const audio = safeAudio(candidate, key) || safeAudio(candidate?.url, key) || safeAudio(candidate?.link, key);
      if (audio) return { audio, title: name || 'Faixa preparada' };
      if (candidate && typeof candidate === 'object') queue.push({ value: candidate, title: name, depth: depth + 1 });
    }
    // Some providers put a direct audio URL in "url" or "link".
    for (const field of ['url', 'link']) {
      const audio = safeAudio(value[field], key);
      if (audio && !fallback) fallback = { audio, title: name || 'Faixa preparada' };
    }
    for (const field of containerFields) {
      if (value[field]) queue.push({ value: value[field], title: name, depth: depth + 1 });
    }
  }
  return fallback || null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método inválido.' });
  const key = process.env.OKARUN_API_KEY?.trim();
  if (!key) return res.status(503).json({ error: 'Token da Okarun não configurado.' });
  let url, refresh;
  try {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const u = new URL(raw.url);
    if (u.protocol !== 'https:' || u.hostname !== 'open.spotify.com' || u.username || u.password || u.port ||
        !/^\/(?:intl-[a-z-]+\/)?track\/[A-Za-z0-9]{22}\/?$/.test(u.pathname)) throw Error();
    url = 'https://open.spotify.com/track/' + u.pathname.split('/').filter(Boolean).at(-1);
    refresh = raw.refresh === true;
  } catch { return res.status(400).json({ error: 'Informe um link válido de uma faixa do Spotify.' }); }

  try {
    const upstream = new URL(endpoint);
    upstream.searchParams.set('apikey', key);
    upstream.searchParams.set('url', url);
    upstream.searchParams.set('limit', '1');
    if (refresh) upstream.searchParams.set('refresh', 'true');
    const r = await tokitoFetch(upstream, 'application/json, audio/mpeg, audio/*;q=0.9');
    if (!r.ok) {
      const retryAfter = r.headers.get('retry-after');
      if (retryAfter) res.setHeader('Retry-After', retryAfter);
      const challenge = r.headers.get('cf-mitigated') === 'challenge';
      const ray = r.headers.get('cf-ray');
      console.warn('Okarun Spotify upstream', { status: r.status, challenge, ray, region: process.env.VERCEL_REGION || 'local' });
      const errors = {
        401: 'Token da Okarun não autorizado (401).',
        403: 'A Okarun recusou a solicitação (403).',
        429: 'Limite de requisições da Okarun atingido (429).'
      };
      return res.status(502).json({ error: errors[r.status] || 'A Okarun retornou HTTP ' + r.status + '.', source: 'okarun', upstreamStatus: r.status, challenge, reference: ray || undefined });
    }
    const type = r.headers.get('content-type') || '';
    if (type.startsWith('audio/')) {
      const declared = Number(r.headers.get('content-length'));
      if (declared > 4000000) {
        try { await r.body?.cancel(); } catch {}
        return res.status(502).json({ error: 'Arquivo excede o limite de resposta da função. A API precisa fornecer um link direto.' });
      }
      const chunks = [];
      let bytes = 0;
      for await (const chunk of r.body) {
        bytes += chunk.byteLength;
        if (bytes > 4000000) return res.status(502).json({ error: 'Arquivo excede o limite de resposta da função. A API precisa fornecer um link direto.' });
        chunks.push(Buffer.from(chunk));
      }
      res.setHeader('Content-Type', type);
      res.setHeader('Content-Disposition', 'attachment; filename="spoti.mp3"');
      return res.send(Buffer.concat(chunks));
    }
    let data;
    try { data = await r.json(); }
    catch { return res.status(502).json({ error: 'A Okarun não retornou JSON nem áudio.', source: 'okarun' }); }
    if (data?.success === false || data?.status === false || data?.error) {
      return res.status(502).json({ error: 'A Okarun não conseguiu preparar a faixa.', source: 'okarun', retryable: false });
    }
    const normalized = normalizeSpotifyResponse(data, key);
    if (!normalized) {
      console.warn('Okarun Spotify response not recognized', { fields: Object.keys(data && typeof data === 'object' ? data : {}).slice(0, 30) });
      return res.status(502).json({ error: 'A resposta da Okarun não contém um link de áudio reconhecido.', source: 'okarun' });
    }
    const artistValue = data?.author ?? data?.artist ?? data?.data?.author ?? data?.result?.author;
    const artist = typeof artistValue === 'string' ? artistValue.trim().slice(0, 180) : undefined;
    const durationValue = data?.time ?? data?.data?.time ?? data?.result?.time;
    const durationLabel = typeof durationValue === 'string' && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(durationValue.trim()) ? durationValue.trim() : undefined;
    return res.json({ ...normalized, artist, durationLabel });
  } catch (err) {
    console.warn('Okarun Spotify connection failed', { name: err?.name, region: process.env.VERCEL_REGION || 'local' });
    return res.status(502).json({ error: err?.name === 'TimeoutError' ? 'A Okarun demorou demais para responder.' : 'Não foi possível conectar à Okarun.', source: 'okarun' });
  }
}
