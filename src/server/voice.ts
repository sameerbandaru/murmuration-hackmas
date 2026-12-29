const VOICE_SPRITE_URL = process.env.VOICE_SPRITE_URL?.replace(/\/$/, '');
const DEEPGRAM_GATEWAY = process.env.DEEPGRAM_GATEWAY_URL?.replace(/\/$/, '');
const DEFAULT_VOICE = 'aura-2-thalia-en';

export interface RadioSegmentInput {
  speaker: string;
  role?: string;
  voice?: string;
  text: string;
}

export interface RadioSegmentOutput extends RadioSegmentInput {
  voice: string;
  mime: string;
  audioBase64: string;
}

export function voiceSpriteConfigured(): boolean {
  return !!VOICE_SPRITE_URL;
}

export function deepgramConfigured(): boolean {
  return !!(VOICE_SPRITE_URL || DEEPGRAM_GATEWAY);
}

async function directSpeak(text: string, voice = DEFAULT_VOICE): Promise<{ bytes: Buffer; contentType: string }> {
  if (!DEEPGRAM_GATEWAY) throw new Error('Deepgram connector is not configured');
  const response = await fetch(`${DEEPGRAM_GATEWAY}/v1/speak?model=${encodeURIComponent(voice)}&encoding=mp3`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 1800) }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Deepgram speak ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return { bytes: Buffer.from(await response.arrayBuffer()), contentType: response.headers.get('content-type') || 'audio/mpeg' };
}

export async function speakText(text: string, voice = DEFAULT_VOICE): Promise<{ bytes: Buffer; contentType: string }> {
  if (VOICE_SPRITE_URL) {
    const response = await fetch(`${VOICE_SPRITE_URL}/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Voice Sprite ${response.status}: ${body.slice(0, 300)}`);
    }
    return { bytes: Buffer.from(await response.arrayBuffer()), contentType: response.headers.get('content-type') || 'audio/mpeg' };
  }
  return directSpeak(text, voice);
}

export async function transcribeAudio(audioBase64: string, mimeType: string): Promise<string> {
  if (VOICE_SPRITE_URL) {
    const response = await fetch(`${VOICE_SPRITE_URL}/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mimeType }),
      signal: AbortSignal.timeout(60_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Voice Sprite ${response.status}: ${JSON.stringify(data).slice(0, 200)}`);
    return String(data.text || '');
  }
  if (!DEEPGRAM_GATEWAY) throw new Error('Deepgram connector is not configured');
  const bytes = Buffer.from(audioBase64, 'base64');
  const response = await fetch(`${DEEPGRAM_GATEWAY}/v1/listen?model=nova-3&smart_format=true&punctuate=true`, {
    method: 'POST',
    headers: { 'Content-Type': mimeType || 'audio/webm' },
    body: bytes,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Deepgram listen ${response.status}: ${text.slice(0, 300)}`);
  const data = JSON.parse(text) as any;
  return data.results?.channels?.[0]?.alternatives?.[0]?.transcript || '';
}

export async function synthesizeRadio(segments: RadioSegmentInput[]): Promise<RadioSegmentOutput[]> {
  const cleaned = segments
    .filter((segment) => segment && segment.text?.trim())
    .map((segment) => ({
      speaker: segment.speaker || 'Flock',
      role: segment.role || '',
      voice: segment.voice || DEFAULT_VOICE,
      text: segment.text.trim().slice(0, 700),
    }));
  if (VOICE_SPRITE_URL) {
    const response = await fetch(`${VOICE_SPRITE_URL}/radio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ segments: cleaned }),
      signal: AbortSignal.timeout(120_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Voice Sprite ${response.status}: ${JSON.stringify(data).slice(0, 200)}`);
    return (data.segments || []) as RadioSegmentOutput[];
  }
  const out: RadioSegmentOutput[] = [];
  for (const segment of cleaned) {
    const audio = await directSpeak(segment.text, segment.voice);
    out.push({ ...segment, mime: audio.contentType, audioBase64: audio.bytes.toString('base64') });
  }
  return out;
}

export async function voiceSpriteHealth(): Promise<{ configured: boolean; url?: string; ok?: boolean; role?: string; sprite?: string }> {
  if (!VOICE_SPRITE_URL) return { configured: false };
  // a paused voice Sprite can take several seconds to wake before it answers
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`${VOICE_SPRITE_URL}/health`, { signal: AbortSignal.timeout(9000) });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.ok === true) {
        return { configured: true, url: VOICE_SPRITE_URL, ok: true, role: data.role, sprite: data.sprite };
      }
    } catch {
      // retry once while the voice Sprite resumes
    }
  }
  return { configured: true, url: VOICE_SPRITE_URL, ok: false };
}
