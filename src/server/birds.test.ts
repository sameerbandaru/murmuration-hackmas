import { describe, expect, it } from 'vitest';
import { loadCorpus, loadSpecies } from './birds.js';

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
