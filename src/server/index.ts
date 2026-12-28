import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { z } from 'zod';
import { DEMO_QUESTION, DEMO_SOURCES } from './demo.js';
import { runFlock } from './flock.js';
import { modelName } from './llm.js';
import { PineconeMemory, pineconeMode } from './pinecone.js';
import { createRun, getRun, listRuns, loadRuns, removeRun, subscribe, touch } from './runStore.js';
import { fetchSource } from './sources.js';
import type { Source } from '../shared/types.js';

await loadRuns();

const app = new Hono();
const memory = new PineconeMemory();
const PORT = Number(process.env.PORT || 8080);

app.get('/api/health', (c) => c.json({
  ok: true,
  pinecone: pineconeMode(),
  index: memory.indexName,
  namespace: memory.namespace,
  model: modelName(),
  sprite: process.env.SPRITE_NAME || null,
}));

app.get('/api/demo', (c) => c.json({ question: DEMO_QUESTION, sources: DEMO_SOURCES }));

app.get('/api/runs', (c) => c.json(listRuns()));

app.get('/api/runs/:id', (c) => {
  const run = getRun(c.req.param('id'));
  return run ? c.json(run) : c.json({ error: 'Run not found' }, 404);
});

app.delete('/api/runs/:id', (c) => {
  return removeRun(c.req.param('id')) ? c.json({ ok: true }) : c.json({ error: 'Run not found' }, 404);
});

const createRunSchema = z.object({
  question: z.string().min(5).max(600),
  urls: z.array(z.string().url()).max(6).default([]),
  notes: z.array(z.object({
    title: z.string().min(1).max(160),
    text: z.string().min(1).max(12_000),
  })).max(6).default([]),
  demo: z.boolean().default(false),
});

app.post('/api/runs', async (c) => {
  const parsed = createRunSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid request', details: parsed.error.flatten() }, 400);
  const input = parsed.data;

  let sources: Source[] = [];
  if (input.demo) {
    sources = DEMO_SOURCES;
  } else {
    const noteSources: Source[] = input.notes.map((note, index) => ({
      id: `src_note_${Date.now()}_${index}`,
      title: note.title,
      text: note.text,
      kind: 'note',
    }));
    const settled = await Promise.allSettled(input.urls.map((url) => fetchSource({ url })));
    const webSources = settled
      .filter((result): result is PromiseFulfilledResult<Source> => result.status === 'fulfilled')
      .map((result) => result.value);
    sources = [...noteSources, ...webSources];
    if (!sources.length) {
      sources = [{
        id: `src_question_${Date.now()}`,
        title: 'My question',
        text: input.question,
        kind: 'note',
      }];
    }
  }

  const run = createRun(input.question, sources);
  void runFlock(run, memory);
  return c.json(run, 201);
});

app.post('/api/memory/search', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (query.length < 2) return c.json({ error: 'Query is required' }, 400);
  if (!memory.configured) return c.json({ error: 'Pinecone is not connected' }, 503);
  try {
    const hits = await memory.search({
      query,
      topK: Math.min(Number(body.topK) || 12, 30),
      runId: typeof body.runId === 'string' ? body.runId : undefined,
    });
    return c.json({ hits, reads: memory.reads });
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
app.get('/', serveStatic({ path: './dist/client/index.html' }));
app.get('*', serveStatic({ path: './dist/client/index.html' }));

serve({ fetch: app.fetch, port: PORT, hostname: '0.0.0.0' }, (info) => {
  console.log(`Murmuration listening on http://0.0.0.0:${info.port}`);
  console.log(`Pinecone: ${pineconeMode()} · index: ${memory.indexName} · model: ${modelName()}`);
});

// Keep the process honest during local development.
process.on('unhandledRejection', (error) => {
  console.error('Unhandled rejection:', error);
});

// Ensure a run is not left in a transient state if the process is asked to stop.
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