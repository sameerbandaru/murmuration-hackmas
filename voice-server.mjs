import http from 'node:http';

const PORT = Number(process.env.PORT || 8081);
const DEEPGRAM = process.env.DEEPGRAM_GATEWAY_URL?.replace(/\/$/, '');
const DEFAULT_VOICE = 'aura-2-thalia-en';
const ALLOWED_VOICES = new Set([
  'aura-2-thalia-en', 'aura-2-orpheus-en', 'aura-2-asteria-en', 'aura-2-zeus-en',
  'aura-2-andromeda-en', 'aura-2-apollo-en', 'aura-2-athena-en', 'aura-2-luna-en',
]);

async function readBody(req, limit = 25 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const body = await readBody(req);
  return body.length ? JSON.parse(body.toString('utf8')) : {};
}

async function synthesize(text, voice = DEFAULT_VOICE) {
  if (!DEEPGRAM) throw new Error('Deepgram connector is not configured on the voice Sprite');
  const model = ALLOWED_VOICES.has(voice) ? voice : DEFAULT_VOICE;
  const response = await fetch(`${DEEPGRAM}/v1/speak?model=${encodeURIComponent(model)}&encoding=mp3`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(text).slice(0, 1800) }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Deepgram speak ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return Buffer.from(await response.arrayBuffer());
}

async function transcribe(audioBase64, mimeType) {
  if (!DEEPGRAM) throw new Error('Deepgram connector is not configured on the voice Sprite');
  const bytes = Buffer.from(audioBase64, 'base64');
  const response = await fetch(`${DEEPGRAM}/v1/listen?model=nova-3&smart_format=true&punctuate=true`, {
    method: 'POST',
    headers: { 'Content-Type': mimeType || 'audio/webm' },
    body: bytes,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Deepgram listen ${response.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  return data.results?.channels?.[0]?.alternatives?.[0]?.transcript || '';
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      return json(res, 200, {
        ok: true,
        role: 'voice-sprite',
        sprite: process.env.SPRITE_NAME || 'murmuration-voice',
        deepgram: !!DEEPGRAM,
        voices: [...ALLOWED_VOICES],
      });
    }
    if (req.method === 'POST' && url.pathname === '/speak') {
      const body = await readJson(req);
      const text = String(body.text || '').trim();
      if (!text) return json(res, 400, { error: 'text is required' });
      const audio = await synthesize(text, body.voice);
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'no-store' });
      return res.end(audio);
    }
    if (req.method === 'POST' && url.pathname === '/transcribe') {
      const body = await readJson(req);
      if (!body.audioBase64) return json(res, 400, { error: 'audioBase64 is required' });
      const text = await transcribe(body.audioBase64, body.mimeType);
      return json(res, 200, { text });
    }
    if (req.method === 'POST' && url.pathname === '/radio') {
      const body = await readJson(req);
      const segments = Array.isArray(body.segments) ? body.segments.slice(0, 8) : [];
      if (!segments.length) return json(res, 400, { error: 'segments are required' });
      const out = await Promise.all(segments.map(async (segment) => {
        const voice = ALLOWED_VOICES.has(segment.voice) ? segment.voice : DEFAULT_VOICE;
        const audio = await synthesize(segment.text, voice);
        return {
          speaker: String(segment.speaker || 'Flock'),
          role: String(segment.role || ''),
          voice,
          text: String(segment.text || ''),
          mime: 'audio/mpeg',
          audioBase64: audio.toString('base64'),
        };
      }));
      return json(res, 200, { segments: out });
    }
    return json(res, 404, { error: 'Not found' });
  } catch (error) {
    return json(res, 500, { error: error instanceof Error ? error.message : 'Voice service failed' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Murmuration voice sprite listening on ${PORT} (deepgram=${!!DEEPGRAM})`);
});
