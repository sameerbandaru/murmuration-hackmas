import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { nanoid } from 'nanoid';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  clearSessionCookie,
  finishLogin,
  getSessionUser,
  setSessionCookie,
  startLogin,
  userMemoryNamespace,
  workosConfigured,
} from './auth.js';
import { BirdGuide, geminiConfigured, loadCorpus, loadSpecies } from './birds.js';
import { briefingDateLabel, briefingPrompt, buildBriefingHighlights } from './briefing.js';
import { boxConfigured, listJournal, recentJournalNotes } from './box.js';
import { DEMO_AUDIO_URL, DEMO_IMAGE_URL, DEMO_QUESTION, DEMO_SOURCES } from './demo.js';
import { followUpPrompt, followUpSchema, runFlock } from './flock.js';
import { altModelName, generateJSON, jsonOnly, modelName } from './llm.js';
import { PineconeMemory, pineconeMode } from './pinecone.js';
import { createRun, getRun, listRuns, loadRuns, removeRun, subscribe, touch } from './runStore.js';
import {
  deepgramConfigured,
  speakText,
  synthesizeRadio,
  transcribeAudio,
  voiceSpriteConfigured,
  voiceSpriteHealth,
} from './voice.js';
import { injectShareMeta } from './share.js';
import { WatchlistStore, watchlistScopeKey } from './watchlist.js';
import { buildYardSummary, noveltyForRun, yardSummaryForRun } from './yard.js';
import type { Run } from '../shared/types.js';

await loadRuns();

const app = new Hono();
app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  c.header('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  await next();
});
const memory = new PineconeMemory();
const guide = new BirdGuide(memory);
const watchlistStore = new WatchlistStore();
const PORT = Number(process.env.PORT || 8080);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });

function findDemoAudio(): string | null {
  const candidates = [
    path.join(process.cwd(), 'dist', 'client', 'birds', 'audio', 'demo_cardinal.mp3'),
    path.join(process.cwd(), 'src', 'client', 'public', 'birds', 'audio', 'demo_cardinal.mp3'),
  ];
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

function findDemoImage(): string | null {
  const candidates = [
    path.join(process.cwd(), 'dist', 'client', 'birds', 'img', 'northern_cardinal.jpg'),
    path.join(process.cwd(), 'src', 'client', 'public', 'birds', 'img', 'northern_cardinal.jpg'),
  ];
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

function requestMemory(c: any): PineconeMemory {
  const user = getSessionUser(c);
  if (!user) return memory;
  return new PineconeMemory({
    indexName: memory.index,
    namespace: userMemoryNamespace(user, memory.namespaceName),
  });
}

app.get('/api/auth/login', (c) => {
  if (!workosConfigured()) return c.json({ error: 'WorkOS is not configured' }, 503);
  const returnTo = c.req.query('returnTo') || '/';
  return c.redirect(startLogin(c, returnTo), 302);
});

app.get('/api/auth/callback', async (c) => {
  if (!workosConfigured()) return c.json({ error: 'WorkOS is not configured' }, 503);
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');
  if (error) return c.redirect(`/?auth_error=${encodeURIComponent(String(error))}`, 302);
  if (!code || !state) return c.json({ error: 'Missing authorization code or state' }, 400);
  try {
    const { user, returnTo } = await finishLogin(c, code, state);
    setSessionCookie(c, user);
    return c.redirect(returnTo || '/', 302);
  } catch (authError) {
    return c.json({ error: authError instanceof Error ? authError.message : 'Sign-in failed' }, 400);
  }
});

app.get('/api/auth/me', (c) => {
  const user = getSessionUser(c);
  return c.json({ configured: workosConfigured(), user });
});

app.post('/api/auth/logout', (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.get('/api/health', (c) => c.json({
  ok: true,
  pinecone: pineconeMode(),
  index: memory.index,
  namespace: memory.namespaceName,
  model: modelName(),
  altModel: altModelName(),
  sprite: process.env.SPRITE_NAME || null,
  birdsIndex: guide.birdsIndex,
  fieldIndex: guide.fieldIndex,
  gemini: geminiConfigured(),
  deepgram: deepgramConfigured(),
  voiceSprite: voiceSpriteConfigured(),
  box: boxConfigured(),
  workos: workosConfigured(),
  corpusSpecies: loadSpecies().length,
}));

app.get('/api/proof', async (c) => {
  const secretPattern = /(API_KEY|APIKEY|TOKEN|SECRET|PASSWORD)$/i;
  const rawKeysInEnv = Object.keys(process.env).filter((key) => secretPattern.test(key));
  const corpus = loadCorpus();
  const countType = (type: string) => corpus.fieldDocs.filter((doc) => doc.doc_type === type).length;
  return c.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    runtime: {
      sprite: process.env.SPRITE_NAME || null,
      node: process.version,
      model: modelName(),
      altModel: altModelName(),
      memoryIndex: memory.index,
      memoryNamespace: memory.namespaceName,
      birdsIndex: guide.birdsIndex,
      fieldIndex: guide.fieldIndex,
    },
    connectors: {
      pinecone: pineconeMode() === 'connector',
      deepgram: deepgramConfigured(),
      box: boxConfigured(),
      openGateway: !!process.env.OPENAI_GATEWAY_URL,
      geminiEmbeddings: geminiConfigured(),
      workos: workosConfigured(),
    },
    auth: workosConfigured() ? 'WorkOS AuthKit with PKCE and signed session cookie' : 'not configured',
    voiceSprite: await voiceSpriteHealth(),
    rawKeysInEnv,
    zeroRawKeys: rawKeysInEnv.length === 0,
    corpus: {
      species: loadSpecies().length,
      speciesDocs: countType('species'),
      audioClips: countType('audio'),
      photos: countType('image'),
    },
    retrieval: {
      signals: [
        'BM25 full-text',
        'hosted llama-text-embed-v2',
        'Gemini Embedding 2 text',
        'Gemini Embedding 2 audio',
        'Gemini Embedding 2 photo',
        'bge-reranker-v2-m3',
      ],
      fusion: 'reciprocal rank fusion',
    },
  });
});

app.get('/api/demo', (c) => c.json({
  question: DEMO_QUESTION,
  audioUrl: DEMO_AUDIO_URL,
  imageUrl: DEMO_IMAGE_URL,
  sources: DEMO_SOURCES,
  speciesCount: loadSpecies().length,
}));

app.get('/api/birds/species', (c) => c.json(loadSpecies()));

const briefingSchema = z.object({
  briefing: z.string().min(30).max(1200),
});

app.post('/api/briefing', async (c) => {
  try {
    const user = getSessionUser(c);
    const scopeKey = watchlistScopeKey(user);
    const summary = buildYardSummary(
      listRuns(),
      user ? { observerId: user.id, observerName: user.name } : {},
    );
    const species = loadSpecies();
    const targetNames = watchlistStore.keys(scopeKey)
      .map((key) => species.find((item) => item.key === key)?.name)
      .filter((name): name is string => !!name);
    const highlights = buildBriefingHighlights(summary, targetNames);
    const notes = await recentJournalNotes(4);
    let memories: Array<{ title: string; text: string }> = [];
    const briefingMemory = requestMemory(c);
    if (briefingMemory.configured) {
      try {
        const hits = await briefingMemory.search({ query: 'recent bird sightings field notes yard', topK: 6 });
        memories = hits.map((hit) => ({
          title: String(hit.fields.title || hit.id),
          text: String(hit.fields.body || hit.fields.text || '').slice(0, 400),
        }));
      } catch {
        memories = [];
      }
    }
    if (!notes.length && !memories.length && !summary.sightings) {
      return c.json({ error: 'No yard journal or Pinecone memories yet. Complete a flight first.' }, 400);
    }
    const boxDigest = notes.map((note) => `[Box: ${note.name}]\n${note.text.slice(0, 900)}`).join('\n\n---\n\n') || 'None.';
    const memoryDigest = memories.map((item) => `[Pinecone memory: ${item.title}]\n${item.text}`).join('\n\n---\n\n') || 'None.';
    const dateLabel = briefingDateLabel();
    const prompt = briefingPrompt(highlights, boxDigest, memoryDigest, dateLabel);
    const result = await generateJSON(prompt, briefingSchema);
    const text = result.briefing.trim();
    let audioBase64: string | undefined;
    let mime = 'audio/mpeg';
    if (deepgramConfigured()) {
      try {
        const speech = await speakText(text);
        audioBase64 = speech.bytes.toString('base64');
        mime = speech.contentType;
      } catch (speechError) {
        console.error('briefing speech failed:', speechError);
      }
    }
    return c.json({
      text,
      audioBase64,
      mime,
      date: dateLabel,
      almanac: highlights,
      sources: {
        boxNotes: notes.length,
        memories: memories.length,
        species: summary.speciesCount,
        sightings: summary.sightings,
      },
    });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Briefing failed' }, 500);
  }
});

app.get('/api/box/journal', async (c) => {
  if (!boxConfigured()) return c.json({ configured: false, entries: [] });
  let lastError: unknown;
  // a cold Box gateway can return an empty listing for a few seconds while the upstream resolves
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const journal = await listJournal(24);
      if (journal.entries?.length) return c.json({ configured: true, ...journal });
      lastError = new Error('Box journal listing was empty');
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
  }
  return c.json({ configured: true, error: lastError instanceof Error ? lastError.message : 'Box journal unavailable', entries: [] }, 200);
});

app.post('/api/birds/ingest', async (c) => {
  try {
    const counts = await guide.ingest();
    return c.json({ ok: true, ...counts });
  } catch (error) {
    return c.json({ ok: false, error: error instanceof Error ? error.message : 'Ingest failed' }, 500);
  }
});

app.post('/api/birds/search', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  const text = typeof body.query === 'string' ? body.query.trim() : '';
  const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : undefined;
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined;
  if (!text && !audioBase64 && !imageBase64) return c.json({ error: 'Query, audio, or image is required' }, 400);
  try {
    const result = await guide.search({
      text,
      audioBase64,
      audioMime: typeof body.audioMime === 'string' ? body.audioMime : undefined,
      imageBase64,
      imageMime: typeof body.imageMime === 'string' ? body.imageMime : undefined,
      topK: Math.min(Number(body.topK) || 8, 12),
    });
    return c.json(result);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Search failed' }, 500);
  }
});

app.post('/api/transcribe', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  if (typeof body.audioBase64 !== 'string' || !body.audioBase64) return c.json({ error: 'audioBase64 is required' }, 400);
  try {
    const text = await transcribeAudio(body.audioBase64, typeof body.mimeType === 'string' ? body.mimeType : 'audio/webm');
    return c.json({ text });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Transcription failed' }, 500);
  }
});

app.post('/api/speak', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return c.json({ error: 'text is required' }, 400);
  try {
    const { bytes, contentType } = await speakText(text);
    return new Response(new Uint8Array(bytes), {
      headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Speech failed' }, 500);
  }
});

const radioCache = new Map<string, { at: number; payload: any }>();
const radioInFlight = new Map<string, Promise<any>>();

// radio is a short broadcast, so cut long traces at a word boundary instead of reading the whole note
function clipSpeech(text: string, max: number): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (boundary > max * 0.55) return cut.slice(0, boundary + 1);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > 0 ? space : max).replace(/[,;:.\s]+$/, '')}.`;
}

async function radioForRun(run: Run): Promise<any> {
  const cached = radioCache.get(run.id);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.payload;
  const pending = radioInFlight.get(run.id);
  if (pending) return pending;
  if (!run.answer) throw new Error('Field note is not ready yet');
  const job = (async () => {
    const id = run.answer!.identification;
    const traces = run.traces.filter((trace) => !trace.id.startsWith('recall_'));
    const pick = (agent: string, kind?: string) => {
      const forAgent = traces.filter((trace) => trace.agent === agent);
      const pool = kind ? forAgent.filter((trace) => trace.kind === kind) : forAgent;
      return [...(pool.length ? pool : forAgent)].sort((a, b) => b.confidence - a.confidence)[0];
    };
    const scout = pick('scout');
    const skeptic = pick('skeptic', 'challenge') || pick('skeptic');
    const weaver = pick('weaver');
    const novelty = noveltyForRun(yardSummaryForRun(listRuns(), run), run);
    const yardLine = novelty?.isNew
      ? 'A new bird for this yard.'
      : novelty && novelty.count > 1
        ? `Sighting number ${novelty.count} in this yard.`
        : '';
    const watchLine = run.answer!.watchlistHit ? ` Watchlist target spotted: ${run.answer!.watchlistHit}.` : '';
    const segments = [
      {
        speaker: 'Editor', role: 'field note', voice: 'aura-2-thalia-en',
        text: `${id?.commonName || 'Flock field note'}, ${Math.round(run.answer!.confidence * 100)} percent confidence.${yardLine ? ` ${yardLine}` : ''}${watchLine}`,
      },
      scout && { speaker: 'Scout', role: 'field marks', voice: 'aura-2-orpheus-en', text: clipSpeech(`${scout.title}. ${scout.text}`, 190) },
      skeptic && { speaker: 'Skeptic', role: 'confusion species', voice: 'aura-2-asteria-en', text: clipSpeech(`${skeptic.title}. ${skeptic.text}`, 190) },
      weaver && { speaker: 'Weaver', role: 'habitat and memory', voice: 'aura-2-zeus-en', text: clipSpeech(`${weaver.title}. ${weaver.text}`, 190) },
      { speaker: 'Editor', role: 'summary', voice: 'aura-2-thalia-en', text: clipSpeech(run.answer!.summary, 260) },
    ].filter(Boolean) as Array<{ speaker: string; role: string; voice: string; text: string }>;
    const voiced = await synthesizeRadio(segments);
    const payload = {
      runId: run.id,
      species: id?.commonName || null,
      voiceSprite: voiceSpriteConfigured(),
      segments: voiced,
    };
    radioCache.set(run.id, { at: Date.now(), payload });
    return payload;
  })();
  radioInFlight.set(run.id, job);
  try {
    return await job;
  } finally {
    radioInFlight.delete(run.id);
  }
}

app.post('/api/runs/:id/radio', async (c) => {
  const run = getRun(c.req.param('id'));
  if (!run) return c.json({ error: 'Run not found' }, 404);
  if (!run.answer) return c.json({ error: 'Field note is not ready yet' }, 400);
  try {
    return c.json(await radioForRun(run));
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Flock radio failed' }, 500);
  }
});

const followUpRequestSchema = z.object({
  question: z.string().max(600).optional(),
  audioBase64: z.string().max(12_000_000).optional(),
  audioMime: z.string().max(80).optional(),
});

app.post('/api/runs/:id/ask', async (c) => {
  const run = getRun(c.req.param('id'));
  if (!run) return c.json({ error: 'Run not found' }, 404);
  if (!run.answer) return c.json({ error: 'Field note is not ready yet' }, 400);
  const parsed = followUpRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid question' }, 400);
  try {
    let question = parsed.data.question?.trim() || '';
    if (!question && parsed.data.audioBase64) {
      question = (await transcribeAudio(parsed.data.audioBase64, parsed.data.audioMime || 'audio/webm')).trim();
    }
    if (question.length < 2) return c.json({ error: 'No question was heard. Try again or type it.' }, 400);
    const result = await generateJSON(followUpPrompt(run, question), followUpSchema);
    const answer = result.answer.trim();
    if (!answer) throw new Error('Model returned an empty follow-up answer');
    let audioBase64: string | null = null;
    let mime = 'audio/mpeg';
    if (deepgramConfigured()) {
      try {
        const speech = await speakText(answer.slice(0, 650));
        audioBase64 = speech.bytes.toString('base64');
        mime = speech.contentType;
      } catch {
        // text answer still works when speech synthesis is unavailable
      }
    }
    return c.json({ runId: run.id, question, answer, audioBase64, mime });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Follow-up failed' }, 500);
  }
});

app.get('/api/yard', (c) => {
  const user = getSessionUser(c);
  const summary = buildYardSummary(
    listRuns(),
    user ? { observerId: user.id, observerName: user.name } : {},
  );
  return c.json(summary);
});

function watchlistState(scopeKey: string, user: ReturnType<typeof getSessionUser>) {
  const species = loadSpecies();
  const byKey = new Map(species.map((item) => [item.key, item]));
  const keys = watchlistStore.keys(scopeKey);
  const targets = keys
    .map((key) => byKey.get(key))
    .filter(Boolean)
    .map((item) => ({ key: item!.key, name: item!.name, sci: item!.sci, image: item!.image }));
  return {
    scope: user ? 'personal' : 'shared',
    observerName: user?.name,
    keys,
    targets,
    available: species.map((item) => ({ key: item.key, name: item.name })),
  };
}

app.get('/api/watchlist', (c) => {
  const user = getSessionUser(c);
  return c.json(watchlistState(watchlistScopeKey(user), user));
});

app.post('/api/watchlist', async (c) => {
  const user = getSessionUser(c);
  const body = await c.req.json().catch(() => null) as any;
  const speciesKey = typeof body?.speciesKey === 'string' ? body.speciesKey : '';
  const watched = body?.watched !== false;
  const species = loadSpecies().find((item) => item.key === speciesKey);
  if (!species) return c.json({ error: 'Unknown species' }, 400);
  const scopeKey = watchlistScopeKey(user);
  watchlistStore.set(scopeKey, speciesKey, watched);
  return c.json(watchlistState(scopeKey, user));
});

app.get('/api/runs', (c) => c.json(listRuns()));

app.get('/api/runs/:id', (c) => {
  const run = getRun(c.req.param('id'));
  return run ? c.json(run) : c.json({ error: 'Run not found' }, 404);
});

app.delete('/api/runs/:id', (c) => {
  return removeRun(c.req.param('id')) ? c.json({ ok: true }) : c.json({ error: 'Run not found' }, 404);
});

const createRunSchema = z.object({
  question: z.string().min(5).max(800),
  audioBase64: z.string().max(22_000_000).optional(),
  audioMime: z.string().max(80).optional(),
  imageBase64: z.string().max(15_000_000).optional(),
  imageMime: z.string().max(80).optional(),
  demo: z.boolean().default(false),
});

app.post('/api/runs', async (c) => {
  const parsed = createRunSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid request', details: parsed.error.flatten() }, 400);
  const input = parsed.data;

  let audioBase64: string | undefined;
  let audioMime: string | undefined;
  let audioUrl: string | undefined;
  let imageBase64: string | undefined;
  let imageMime: string | undefined;
  let imageUrl: string | undefined;

  if (input.demo) {
    const demoPath = findDemoAudio();
    if (demoPath) {
      audioBase64 = readFileSync(demoPath).toString('base64');
      audioMime = 'audio/mpeg';
    }
    audioUrl = DEMO_AUDIO_URL;
    const demoImage = findDemoImage();
    if (demoImage) {
      imageBase64 = readFileSync(demoImage).toString('base64');
      imageMime = 'image/jpeg';
    }
    imageUrl = DEMO_IMAGE_URL;
  } else {
    if (input.audioBase64) {
      const mime = input.audioMime || 'audio/webm';
      const ext = mime.includes('wav') ? 'wav' : mime.includes('mpeg') || mime.includes('mp3') ? 'mp3'
        : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : 'webm';
      const filename = `${nanoid(10)}.${ext}`;
      writeFileSync(path.join(UPLOAD_DIR, filename), Buffer.from(input.audioBase64, 'base64'));
      audioUrl = `/api/uploads/${filename}`;
      audioBase64 = input.audioBase64;
      audioMime = mime;
    }
    if (input.imageBase64) {
      const mime = input.imageMime || 'image/jpeg';
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      const filename = `${nanoid(10)}.${ext}`;
      writeFileSync(path.join(UPLOAD_DIR, filename), Buffer.from(input.imageBase64, 'base64'));
      imageUrl = `/api/uploads/${filename}`;
      imageBase64 = input.imageBase64;
      imageMime = mime;
    }
  }

  const user = getSessionUser(c);
  const runMemory = requestMemory(c);
  const run: Run = createRun(input.question, []);
  if (user) run.observer = { id: user.id, email: user.email, name: user.name };
  const watchKeys = watchlistStore.keys(watchlistScopeKey(user));
  const watchNames = loadSpecies().filter((item) => watchKeys.includes(item.key)).map((item) => item.name);
  if (watchNames.length) run.watchlist = watchNames;
  if (audioUrl) run.audioUrl = audioUrl;
  if (imageUrl) run.imageUrl = imageUrl;
  if (audioUrl || imageUrl || user || watchNames.length) touch(run);
  void runFlock(run, runMemory, guide, { audioBase64, audioMime, imageBase64, imageMime }).then(() => {
    const finished = getRun(run.id);
    // pre-render the broadcast so the debate button plays instantly once the field note is read
    if (finished?.status === 'done' && deepgramConfigured()) {
      void radioForRun(finished).catch(() => {});
    }
  });
  return c.json(run, 201);
});

app.get('/api/uploads/:file', (c) => {
  const file = path.basename(c.req.param('file'));
  const full = path.join(UPLOAD_DIR, file);
  if (!existsSync(full)) return c.json({ error: 'Not found' }, 404);
  const ext = path.extname(file).toLowerCase();
  const type = ext === '.mp3' ? 'audio/mpeg' : ext === '.wav' ? 'audio/wav'
    : ext === '.ogg' ? 'audio/ogg' : ext === '.m4a' ? 'audio/mp4'
    : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.png' ? 'image/png'
    : ext === '.webp' ? 'image/webp' : 'audio/webm';
  return new Response(new Uint8Array(readFileSync(full)), {
    headers: { 'Content-Type': type, 'Cache-Control': 'no-store' },
  });
});

app.post('/api/memory/search', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (query.length < 2) return c.json({ error: 'Query is required' }, 400);
  const searchMemory = requestMemory(c);
  if (!searchMemory.configured) return c.json({ error: 'Pinecone is not connected' }, 503);
  try {
    const hits = await searchMemory.search({
      query,
      topK: Math.min(Number(body.topK) || 12, 30),
      runId: typeof body.runId === 'string' ? body.runId : undefined,
    });
    return c.json({ hits, reads: searchMemory.reads });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Search failed' }, 500);
  }
});

app.get('/api/runs/:id/events', (c) => {
  const run = getRun(c.req.param('id'));
  if (!run) return c.json({ error: 'Run not found' }, 404);

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | undefined;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
          unsubscribe?.();
        }
      };
      send('snapshot', run);
      unsubscribe = subscribe(run.id, (event) => send(event.type, event.payload));
      const keepAlive = setInterval(() => send('ping', { at: new Date().toISOString() }), 15_000);
      c.req.raw.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(keepAlive);
        unsubscribe?.();
        try { controller.close(); } catch { /* already closed */ }
      });
    },
    cancel() {
      closed = true;
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});

app.use('/assets/*', serveStatic({ root: './dist/client' }));
app.use('/birds/*', serveStatic({ root: './dist/client' }));
app.get('/manifest.webmanifest', serveStatic({ path: './dist/client/manifest.webmanifest' }));
app.get('/favicon.svg', serveStatic({ path: './dist/client/favicon.svg' }));
app.get('/sw.js', serveStatic({ path: './dist/client/sw.js' }));
app.get('/icon-192.png', serveStatic({ path: './dist/client/icon-192.png' }));
app.get('/icon-512.png', serveStatic({ path: './dist/client/icon-512.png' }));
app.get('/apple-touch-icon.png', serveStatic({ path: './dist/client/apple-touch-icon.png' }));

const CLIENT_INDEX = path.join(process.cwd(), 'dist/client/index.html');
app.get('/f/:id', (c) => {
  const run = getRun(c.req.param('id'));
  if (!run) return c.redirect('/');
  try {
    const baseUrl = process.env.PUBLIC_URL || new URL(c.req.url).origin;
    return c.html(injectShareMeta(readFileSync(CLIENT_INDEX, 'utf8'), run, baseUrl));
  } catch {
    return c.redirect('/');
  }
});

app.get('/', serveStatic({ path: './dist/client/index.html' }));
app.get('*', serveStatic({ path: './dist/client/index.html' }));

serve({ fetch: app.fetch, port: PORT, hostname: '0.0.0.0' }, (info) => {
  console.log(`Murmuration listening on http://0.0.0.0:${info.port}`);
  console.log(`Pinecone: ${pineconeMode()} · memory index: ${memory.index} · birds: ${guide.birdsIndex}/${guide.fieldIndex} · model: ${modelName()}`);
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled rejection:', error);
});

process.on('SIGTERM', () => {
  for (const run of listRuns()) {
    if (!['done', 'error'].includes(run.status)) {
      run.status = 'error';
      run.error = 'The Sprite stopped before this flight finished.';
      touch(run);
    }
  }
  setTimeout(() => process.exit(0), 400);
});
