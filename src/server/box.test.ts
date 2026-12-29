import { describe, expect, it } from 'vitest';
import type { Answer, Run, Source } from '../shared/types.js';
import { fieldNoteMarkdown, fileKind, slug } from './box.js';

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
