import { describe, expect, it } from 'vitest';
import { briefingDateLabel, briefingPrompt, buildBriefingHighlights } from './briefing.js';
import type { YardSummary } from './yard.js';

const summary: YardSummary = {
  scope: 'shared',
  speciesCount: 3,
  sightings: 6,
  species: [
    {
      commonName: 'Northern cardinal',
      scientificName: 'Cardinalis cardinalis',
      count: 4,
      firstSeen: '2026-12-28T08:00:00.000Z',
      lastSeen: '2026-12-30T08:00:00.000Z',
      firstRunId: 'run_1',
      latestRunId: 'run_6',
      bestConfidence: 0.95,
    },
    {
      commonName: 'Blue jay',
      scientificName: 'Cyanocitta cristata',
      count: 1,
      firstSeen: '2026-12-30T09:00:00.000Z',
      lastSeen: '2026-12-30T09:00:00.000Z',
      firstRunId: 'run_7',
      latestRunId: 'run_7',
      bestConfidence: 0.9,
    },
    {
      commonName: 'Black-capped chickadee',
      scientificName: 'Poecile atricapillus',
      count: 2,
      firstSeen: '2026-12-29T08:00:00.000Z',
      lastSeen: '2026-12-29T10:00:00.000Z',
      firstRunId: 'run_2',
      latestRunId: 'run_4',
      bestConfidence: 0.92,
    },
  ],
  timeline: [
    { runId: 'run_7', commonName: 'Blue jay', scientificName: 'Cyanocitta cristata', createdAt: '2026-12-30T09:00:00.000Z', confidence: 0.9 },
    { runId: 'run_6', commonName: 'Northern cardinal', scientificName: 'Cardinalis cardinalis', createdAt: '2026-12-30T08:00:00.000Z', confidence: 0.95 },
    { runId: 'run_5', commonName: 'Northern cardinal', scientificName: 'Cardinalis cardinalis', createdAt: '2026-12-29T12:00:00.000Z', confidence: 0.9 },
  ],
};

describe('daily yard briefing highlights', () => {
  it('orders first sightings newest first and repeat visitors by count', () => {
    const highlights = buildBriefingHighlights(summary, []);
    expect(highlights.speciesCount).toBe(3);
    expect(highlights.sightings).toBe(6);
    expect(highlights.firstSightings.map((item) => item.commonName)).toEqual(['Blue jay', 'Black-capped chickadee', 'Northern cardinal']);
    expect(highlights.repeatVisitors.map((item) => [item.commonName, item.count])).toEqual([
      ['Northern cardinal', 4],
      ['Black-capped chickadee', 2],
    ]);
  });

  it('reports watchlist hits from scoped sightings with the latest date', () => {
    const highlights = buildBriefingHighlights(summary, ['Northern cardinal', 'Baltimore oriole']);
    expect(highlights.watchlistTargets).toEqual(['Northern cardinal', 'Baltimore oriole']);
    expect(highlights.watchlistHits).toEqual([{ commonName: 'Northern cardinal', date: '2026-12-30T08:00:00.000Z' }]);
  });

  it('builds a prompt that calls out first sightings, repeat visitors, watchlist targets, and hits', () => {
    const highlights = buildBriefingHighlights(summary, ['Northern cardinal', 'Baltimore oriole']);
    const prompt = briefingPrompt(highlights, '[Box: note]', '[Pinecone: memory]', 'Wednesday, December 30, 2026');
    expect(prompt).toContain('Wednesday, December 30, 2026');
    expect(prompt).toContain('3 species remembered across 6 sightings');
    expect(prompt).toContain('First sightings');
    expect(prompt).toContain('Blue jay (first seen 2026-12-30');
    expect(prompt).toContain('Repeat visitors');
    expect(prompt).toContain('Northern cardinal (4 sightings');
    expect(prompt).toContain('Watchlist targets: Northern cardinal, Baltimore oriole');
    expect(prompt).toContain('Watchlist hits: Northern cardinal (seen 2026-12-30)');
    expect(prompt).toContain('3 to 5 sentence spoken briefing');
  });

  it('handles a quiet yard with no repeats or watchlist targets', () => {
    const quiet: YardSummary = {
      scope: 'shared',
      speciesCount: 0,
      sightings: 0,
      species: [],
      timeline: [],
    };
    const highlights = buildBriefingHighlights(quiet, []);
    const prompt = briefingPrompt(highlights, 'None.', 'None.', 'Wednesday, December 30, 2026');
    expect(highlights.firstSightings).toEqual([]);
    expect(highlights.repeatVisitors).toEqual([]);
    expect(highlights.watchlistHits).toEqual([]);
    expect(prompt).toContain('First sightings (newest first): None yet.');
    expect(prompt).toContain('Watchlist targets: None set.');
  });

  it('formats a UTC date label for the spoken briefing', () => {
    expect(briefingDateLabel(new Date('2026-12-30T02:00:00.000Z'))).toBe('Wednesday, December 30, 2026');
  });
});
