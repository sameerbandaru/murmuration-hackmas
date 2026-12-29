import { describe, expect, it } from 'vitest';
import type { Source } from '../shared/types.js';
import { buildIdentification, findSource, validSourceIds } from './flock.js';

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
