import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Trace } from '../shared/types.js';

let server: Server;
let baseUrl = '';
const requests: Array<{ method: string; url: string; body: any }> = [];

const trace: Trace = {
  id: 'tr_test',
  runId: 'run_test',
  agent: 'scout',
  kind: 'evidence',
  title: 'Local rules matter',
  text: 'Starlings coordinate through local interactions rather than a central controller.',
  confidence: 0.82,
  sourceIds: ['demo_starling'],
  parentIds: [],
  tags: ['flocking'],
  createdAt: new Date().toISOString(),
};

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => raw += chunk);
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      requests.push({ method: req.method!, url: req.url!, body });
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET' && req.url === '/indexes') {
        res.end(JSON.stringify({ indexes: [{ name: 'murmuration' }] }));
      } else if (req.method === 'GET' && req.url === '/indexes/murmuration') {
        res.end(JSON.stringify({ name: 'murmuration', host: 'index.example', status: { state: 'Ready' } }));
      } else if (req.url?.endsWith('/documents/search')) {
        res.end(JSON.stringify({
          matches: [{
            _id: 'tr_test',
            _score: 0.0321,
            _clauses: [{ rank: 2, score: 0.81 }, { rank: 1, score: 7.4 }],
            title: trace.title,
            body: trace.text,
            agent: 'scout',
          }],
          namespace: 'personal',
          usage: {},
        }));
      } else if (req.url === '/rerank') {
        res.end(JSON.stringify({ data: [{ index: 0, score: 0.97 }], usage: {} }));
      } else {
        res.end(JSON.stringify({}));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No test port');
  baseUrl = `http://127.0.0.1:${address.port}`;
  vi.stubEnv('PINECONE_GATEWAY_URL', baseUrl);
  vi.stubEnv('PINECONE_API_KEY', '');
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('PineconeMemory connector transport', () => {
  it('writes traces and searches with semantic + lexical fusion', async () => {
    const { PineconeMemory } = await import('./pinecone.js');
    const memory = new PineconeMemory();
    expect(memory.configured).toBe(true);

    await memory.upsertTraces([trace], 'What can flocks teach agents?');
    const hits = await memory.search({ query: 'local rules', topK: 5, runId: 'run_test' });

    const upsert = requests.find((request) => request.url.endsWith('/documents/upsert'));
    expect(upsert?.url).toBe('/indexes/murmuration/namespaces/personal/documents/upsert');
    expect(upsert?.body.documents[0]).toMatchObject({
      _id: 'tr_test',
      run_id: 'run_test',
      agent: 'scout',
      source_ids: ['demo_starling'],
    });

    const search = requests.find((request) => request.url.endsWith('/documents/search'));
    expect(search?.body.score_by).toHaveLength(2);
    expect(search?.body.score_by.map((clause: any) => clause.type)).toEqual(['embed', 'text']);
    expect(search?.body.fusion).toMatchObject({ type: 'rrf', include_scores: true });
    expect(search?.body.filter).toEqual({ run_id: { $eq: 'run_test' } });
    expect(hits[0]).toMatchObject({ id: 'tr_test', semanticRank: 2, lexicalRank: 1 });
    expect(memory.reads).toBe(1);
    expect(memory.writes).toBe(1);
  });

  it('uses Pinecone reranking for the final evidence order', async () => {
    const { PineconeMemory } = await import('./pinecone.js');
    const memory = new PineconeMemory();
    const ranked = await memory.rerank('local rules', [trace], 1);
    expect(ranked).toEqual([{ id: 'tr_test', score: 0.97 }]);
    const rerank = requests.find((request) => request.url === '/rerank');
    expect(rerank?.body).toMatchObject({ model: 'bge-reranker-v2-m3', rank_fields: ['text'] });
  });
});