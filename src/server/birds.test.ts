import { afterEach, describe, expect, it, vi } from 'vitest';
import { BirdGuide, loadCorpus, loadSpecies } from './birds.js';

afterEach(() => vi.unstubAllGlobals());

function stubEmbeddings() {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ embedding: { values: Array(768).fill(0.01) } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })));
}

function fakeMemory(options: {
  textMatches?: any[];
  geminiMatches?: any[];
  imageMatches?: any[];
  rerank?: Record<string, number>;
}) {
  const calls: Array<{ index: string; body: any }> = [];
  const memory = {
    configured: true,
    reads: 0,
    calls,
    async ensureIndexNamed() {},
    async searchRaw(index: string, _namespace: string, body: any) {
      calls.push({ index, body });
      const clause = body.score_by?.[0];
      if (index === 'murmuration-birds') return { matches: options.textMatches || [] };
      if (clause?.alias === 'gemini') return { matches: options.geminiMatches || [] };
      if (clause?.alias === 'image') return { matches: options.imageMatches || [] };
      return { matches: [] };
    },
    async rerankDocs(_query: string, docs: Array<{ id: string }>) {
      return docs
        .map((doc) => ({ id: doc.id, score: options.rerank?.[doc.id] ?? 0.01 }))
        .sort((a, b) => b.score - a.score);
    },
  };
  return memory;
}

describe('bird corpus', () => {
  it('loads species text, audio clips, and photos for the field guide', () => {
    const corpus = loadCorpus();
    const count = (type: string) => corpus.fieldDocs.filter((doc) => doc.doc_type === type).length;
    expect(corpus.speciesDocs.length).toBeGreaterThanOrEqual(50);
    expect(count('audio')).toBeGreaterThanOrEqual(90);
    expect(count('image')).toBeGreaterThanOrEqual(49);
  });

  it('lists species with images and recordings for the app', () => {
    const species = loadSpecies();
    expect(species.length).toBeGreaterThanOrEqual(50);
    expect(species.filter((item) => item.image).length).toBeGreaterThanOrEqual(49);
    expect(species.filter((item) => item.audio.length > 0).length).toBeGreaterThanOrEqual(45);
    expect(species.some((item) => item.key === 'northern_cardinal')).toBe(true);
  });

  it('uses field-guide text that mentions voice or plumage for the Baltimore oriole', () => {
    const oriole = loadCorpus().speciesDocs.find((doc) => doc.species_key === 'baltimore_oriole');
    expect(oriole?.text).toMatch(/orange|black/i);
    expect(oriole?.text).toMatch(/song|whistle|call/i);
  });
});

describe('field-guide search', () => {
  it('rejects an empty query', async () => {
    const guide = new BirdGuide(fakeMemory({}) as any);
    await expect(guide.search({})).rejects.toThrow('Give the flock a description, an audio clip, or a photo.');
  });

  it('merges hosted hybrid ranks and Gemini text ranks before reranking', async () => {
    stubEmbeddings();
    const memory = fakeMemory({
      textMatches: [
        { _id: 'species_northern_cardinal', _clauses: [{ rank: 2 }, { rank: 1 }], species_key: 'northern_cardinal', doc_type: 'species' },
        { _id: 'species_cedar_waxwing', _clauses: [{ rank: 1 }, { rank: 2 }], species_key: 'cedar_waxwing', doc_type: 'species' },
      ],
      geminiMatches: [
        { _id: 'species_northern_cardinal', species_key: 'northern_cardinal', doc_type: 'species' },
        { _id: 'species_cedar_waxwing', species_key: 'cedar_waxwing', doc_type: 'species' },
      ],
      rerank: { northern_cardinal: 0.7, cedar_waxwing: 0.2 },
    });
    const guide = new BirdGuide(memory as any);
    const result = await guide.search({ text: 'red crested bird with black mask' });
    expect(result.candidates[0].species_key).toBe('northern_cardinal');
    expect(result.candidates[0].ranks).toMatchObject({ semantic: 2, lexical: 1, gemini: 1, rerank: 1 });
    expect(result.raw).toMatchObject({ textHits: 2, geminiTextHits: 2, reranked: true });
  });

  it('promotes a species that leads every Pinecone signal when rerank disagrees', async () => {
    stubEmbeddings();
    const memory = fakeMemory({
      textMatches: [
        { _id: 'species_chipping_sparrow', _clauses: [{ rank: 1 }, { rank: 1 }], species_key: 'chipping_sparrow', doc_type: 'species' },
        { _id: 'species_eastern_phoebe', _clauses: [{ rank: 2 }, { rank: 2 }], species_key: 'eastern_phoebe', doc_type: 'species' },
      ],
      geminiMatches: [
        { _id: 'species_chipping_sparrow', species_key: 'chipping_sparrow', doc_type: 'species' },
        { _id: 'species_eastern_phoebe', species_key: 'eastern_phoebe', doc_type: 'species' },
      ],
      rerank: { eastern_phoebe: 0.6, chipping_sparrow: 0.2 },
    });
    const guide = new BirdGuide(memory as any);
    const result = await guide.search({ text: 'small brown bird with chestnut cap and chip call' });
    expect(result.candidates[0].species_key).toBe('chipping_sparrow');
    expect(result.candidates[0].ranks.rerank).toBe(2);
  });

  it('adds a photo vector rank when an image is supplied', async () => {
    stubEmbeddings();
    const memory = fakeMemory({
      imageMatches: [
        { _id: 'image_northern_cardinal', species_key: 'northern_cardinal', doc_type: 'image' },
        { _id: 'image_scarlet_tanager', species_key: 'scarlet_tanager', doc_type: 'image' },
      ],
    });
    const guide = new BirdGuide(memory as any);
    const result = await guide.search({ imageBase64: 'AAAA', imageMime: 'image/jpeg' });
    expect(result.candidates[0].species_key).toBe('northern_cardinal');
    expect(result.candidates[0].ranks.image).toBe(1);
    expect(result.raw.imageHits).toBe(2);
    expect(memory.calls.some((call) => call.body.score_by?.[0]?.alias === 'image')).toBe(true);
  });
});
