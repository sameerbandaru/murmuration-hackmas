import { describe, expect, it } from 'vitest';
import type { Run, Source } from '../shared/types.js';
import { answerSchema, buildIdentification, findSource, followUpPrompt, followUpSchema, validSourceIds } from './flock.js';

const sources: Source[] = [
  {
    id: 'species_northern_cardinal',
    title: 'Northern cardinal (Cardinalis cardinalis)',
    url: 'https://en.wikipedia.org/wiki/Northern_cardinal',
    text: 'Crested red songbird.',
    kind: 'bird',
    image: '/birds/img/northern_cardinal.jpg',
    scientificName: 'Cardinalis cardinalis',
  },
  {
    id: 'species_cedar_waxwing',
    title: 'Cedar waxwing (Bombycilla cedrorum)',
    url: 'https://en.wikipedia.org/wiki/Cedar_waxwing',
    text: 'Brown and yellow crested bird.',
    kind: 'bird',
    image: '/birds/img/cedar_waxwing.jpg',
    scientificName: 'Bombycilla cedrorum',
  },
];

describe('bird identification helpers', () => {
  it('finds a candidate species by common name regardless of case', () => {
    expect(findSource('northern cardinal', '', sources)?.id).toBe('species_northern_cardinal');
  });

  it('finds a candidate species by scientific name when the common name differs', () => {
    expect(findSource('Cardinal', 'Cardinalis cardinalis', sources)?.id).toBe('species_northern_cardinal');
  });

  it('returns undefined when no candidate matches', () => {
    expect(findSource('Pileated woodpecker', 'Dryocopus pileatus', sources)).toBeUndefined();
  });

  it('drops unknown source ids and removes duplicates', () => {
    expect(validSourceIds(
      ['species_northern_cardinal', 'species_northern_cardinal', 'species_missing'],
      sources,
    )).toEqual(['species_northern_cardinal']);
  });

  it('keeps alternative species metadata from matching sources', () => {
    const identification = buildIdentification(
      sources[0],
      [{ commonName: 'cedar waxwing', reason: 'Also has a crest.' }],
      0.82,
      sources,
    );
    expect(identification.commonName).toBe('Northern cardinal');
    expect(identification.scientificName).toBe('Cardinalis cardinalis');
    expect(identification.image).toBe('/birds/img/northern_cardinal.jpg');
    expect(identification.alternatives[0]).toMatchObject({
      commonName: 'Cedar waxwing',
      scientificName: 'Bombycilla cedrorum',
      image: '/birds/img/cedar_waxwing.jpg',
      reason: 'Also has a crest.',
    });
  });
});

describe('follow-up questions', () => {
  it('builds a follow-up prompt grounded in the field note and candidates', () => {
    const run = {
      id: 'run_1',
      question: 'Bright red crested bird with a black mask.',
      status: 'done',
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
      sources,
      traces: [],
      stats: { pineconeReads: 0, pineconeWrites: 0, recalledMemories: 0, agents: 3 },
      answer: {
        summary: 'Adult male Northern cardinal.',
        points: [{ text: 'Red body and crest point to Northern cardinal.', citationIds: ['species_northern_cardinal'] }],
        disagreements: [{ text: 'Cedar waxwing also has a crest.', traceIds: [] }],
        confidence: 0.94,
        citations: [],
        identification: {
          commonName: 'Northern cardinal',
          scientificName: 'Cardinalis cardinalis',
          confidence: 0.94,
          alternatives: [],
        },
      },
    } as Run;
    const prompt = followUpPrompt(run, 'How is this different from a cedar waxwing?');
    expect(prompt).toContain('How is this different from a cedar waxwing?');
    expect(prompt).toContain('Northern cardinal');
    expect(prompt).toContain('species_cedar_waxwing');
    expect(prompt).toContain('Cedar waxwing also has a crest.');
    expect(prompt).toContain('2-3 spoken sentences');
  });

  it('accepts a spoken answer and falls back to an empty string when missing', () => {
    expect(followUpSchema.parse({ answer: 'The cardinal has a thick orange bill.' }).answer).toBe('The cardinal has a thick orange bill.');
    expect(followUpSchema.parse({}).answer).toBe('');
  });
});

describe('field note schema', () => {
  it('fills optional lists and coerces confidence when the model omits them', () => {
    const parsed = answerSchema.parse({
      commonName: 'Northern cardinal',
      scientificName: 'Cardinalis cardinalis',
      confidence: '0.88',
      summary: 'A bright red crested bird with a black mask.',
      points: [{ text: 'Black mask and crest point to the cardinal.', citationIds: ['species_northern_cardinal'] }],
    });
    expect(parsed.confidence).toBe(0.88);
    expect(parsed.alternatives).toEqual([]);
    expect(parsed.disagreements).toEqual([]);
  });

  it('keeps alternatives and disagreements when the model returns them', () => {
    const parsed = answerSchema.parse({
      commonName: 'Northern cardinal',
      confidence: 0.8,
      summary: 'A bright red crested bird with a black mask.',
      points: [{ text: 'Black mask and crest point to the cardinal.', citationIds: [] }],
      alternatives: [{ commonName: 'Cedar waxwing', reason: 'Also has a crest.' }],
      disagreements: [{ text: 'Song alone is weak evidence.', traceIds: ['tr_1'] }],
    });
    expect(parsed.alternatives[0].commonName).toBe('Cedar waxwing');
    expect(parsed.disagreements[0].traceIds).toEqual(['tr_1']);
  });
});
