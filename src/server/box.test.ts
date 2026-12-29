import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Answer, Run, Source } from '../shared/types.js';
import { fieldNoteMarkdown, fileKind, slug } from './box.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const sources: Source[] = [
  {
    id: 'species_northern_cardinal',
    title: 'Northern cardinal (Cardinalis cardinalis)',
    url: 'https://en.wikipedia.org/wiki/Northern_cardinal',
    text: 'A crested red songbird with a black mask.',
    kind: 'bird',
    scientificName: 'Cardinalis cardinalis',
    ranks: { rerank: 1, semantic: 2, lexical: 1, gemini: 1, audio: 1, image: 1 },
  },
  {
    id: 'species_cedar_waxwing',
    title: 'Cedar waxwing (Bombycilla cedrorum)',
    url: 'https://en.wikipedia.org/wiki/Cedar_waxwing',
    text: 'A brown, gray, and yellow bird with a crest.',
    kind: 'bird',
    scientificName: 'Bombycilla cedrorum',
    ranks: { rerank: 2, semantic: 1, lexical: 2, gemini: 2 },
  },
];

const run: Run = {
  id: 'run_test',
  question: 'Bright red bird with a crest and a black mask.',
  status: 'done',
  createdAt: '2026-12-29T08:00:00.000Z',
  updatedAt: '2026-12-29T08:00:00.000Z',
  sources,
  traces: [{
    id: 'tr_1',
    runId: 'run_test',
    agent: 'scout',
    kind: 'evidence',
    title: 'Crest and mask point to cardinal',
    text: 'The red body, crest, and black mask match the northern cardinal account.',
    confidence: 0.9,
    sourceIds: ['species_northern_cardinal'],
    parentIds: [],
    tags: ['field-mark'],
    createdAt: '2026-12-29T08:00:01.000Z',
  }],
  stats: { pineconeReads: 2, pineconeWrites: 3, recalledMemories: 0, agents: 3 },
};

const answer: Answer = {
  summary: 'This is a male Northern cardinal.',
  points: [{ text: 'The black mask and pointed crest are diagnostic.', citationIds: ['species_northern_cardinal'] }],
  disagreements: [{ text: 'The skeptic noted that female cardinals also show some red.', traceIds: ['tr_1'] }],
  confidence: 0.9,
  citations: [{ id: 'species_northern_cardinal', title: 'Northern cardinal (Cardinalis cardinalis)', url: 'https://en.wikipedia.org/wiki/Northern_cardinal' }],
  identification: {
    commonName: 'Northern cardinal',
    scientificName: 'Cardinalis cardinalis',
    image: '/birds/img/northern_cardinal.jpg',
    confidence: 0.9,
    alternatives: [{ commonName: 'Cedar waxwing', reason: 'Has a crest but lacks the red body and black mask.' }],
  },
};

describe('Box archive helpers', () => {
  it('classifies field notes, photos, and recordings by extension', () => {
    expect(fileKind('Field Note - Northern cardinal.md')).toBe('note');
    expect(fileKind('northern-cardinal-photo.jpg')).toBe('photo');
    expect(fileKind('northern-cardinal-recording.mp3')).toBe('audio');
    expect(fileKind('notes.txt')).toBe('other');
  });

  it('builds a file-name slug from a species name', () => {
    expect(slug('Northern cardinal')).toBe('northern-cardinal');
    expect(slug('  Black-capped chickadee! ')).toBe('black-capped-chickadee');
    expect(slug('')).toBe('field-note');
  });

  it('includes identification, citations, disagreement, and retrieval ranks in the field note', () => {
    const note = fieldNoteMarkdown(run, answer);
    expect(note).toContain('Northern cardinal (*Cardinalis cardinalis*)');
    expect(note).toContain('This is a male Northern cardinal.');
    expect(note).toContain('The black mask and pointed crest are diagnostic.');
    expect(note).toContain('The skeptic noted that female cardinals also show some red.');
    expect(note).toContain('Northern cardinal (Cardinalis cardinalis)** — rerank #1, hosted-semantic #2, BM25 #1, gemini-text #1, audio-vector #1');
    expect(note).toContain('https://en.wikipedia.org/wiki/Northern_cardinal');
    expect(note).toContain('Crest and mask point to cardinal');
  });

  it('records the signed-in observer in the field note', () => {
    const note = fieldNoteMarkdown({
      ...run,
      observer: { id: 'user_123', email: 'birder@example.com', name: 'Sameer' },
    }, answer);
    expect(note).toContain('- **Observer:** Sameer (birder@example.com)');
  });
});

describe('Box archive verification', () => {
  it('uploads the note, photo, and recording and verifies each by SHA-256', async () => {
    vi.stubEnv('BOX_GATEWAY_URL', 'http://box.test');
    vi.resetModules();
    const uploaded = new Map<string, Buffer>();
    const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
      if (url.endsWith('/2.0/folders/0/items?limit=1000')) {
        return new Response(JSON.stringify({ entries: [] }), { status: 200 });
      }
      if (url.endsWith('/2.0/folders') && init.method === 'POST') {
        return new Response(JSON.stringify({ id: 'folder_1', name: 'Murmuration Yard Journal' }), { status: 201 });
      }
      if (url.endsWith('/upload/files/content') && init.method === 'POST') {
        const form = init.body as FormData;
        const file = form.get('file') as File;
        const bytes = Buffer.from(await file.arrayBuffer());
        const id = `file_${uploaded.size + 1}`;
        uploaded.set(id, bytes);
        return new Response(JSON.stringify({ entries: [{ id, name: file.name }] }), { status: 201 });
      }
      const match = url.match(/\/2\.0\/files\/(file_\d+)\/content$/);
      if (match) {
        const bytes = uploaded.get(match[1]);
        if (!bytes) return new Response('missing', { status: 404 });
        return new Response(new Uint8Array(bytes), { status: 200 });
      }
      return new Response('unexpected request', { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { archiveFieldNote } = await import('./box.js');
    const archive = await archiveFieldNote(
      { ...run, audioUrl: '/birds/audio/demo_cardinal.mp3' },
      { ...answer, identification: { ...answer.identification!, audio: [{ url: '/birds/audio/demo_cardinal.mp3' }] } },
    );
    expect(archive).not.toBeNull();
    expect(archive?.verified).toBe(true);
    expect(archive?.files.map((file) => file.type)).toEqual(['note', 'photo', 'audio']);
    expect(archive?.files.every((file) => file.verified === true && file.sha256?.length === 64)).toBe(true);
    expect(archive?.noteSha256).toHaveLength(64);
    expect(uploaded.size).toBe(3);
  });
});
