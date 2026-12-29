import { describe, expect, it } from 'vitest';
import type { Run } from '../shared/types.js';
import { buildYardSummary, noveltyForRun, yardSummaryForRun } from './yard.js';

function sighting(
  id: string,
  commonName: string,
  createdAt: string,
  options: { confidence?: number; observer?: { id: string; email: string; name: string } } = {},
): Run {
  return {
    id,
    question: `Saw a ${commonName}`,
    status: 'done',
    createdAt,
    updatedAt: createdAt,
    sources: [],
    traces: [],
    stats: { pineconeReads: 0, pineconeWrites: 0, recalledMemories: 0, agents: 3 },
    observer: options.observer,
    answer: {
      summary: `${commonName} field note`,
      points: [],
      disagreements: [],
      confidence: options.confidence ?? 0.9,
      citations: [],
      identification: {
        commonName,
        scientificName: `${commonName} scientific`,
        image: `/birds/img/${commonName.toLowerCase().replace(/\s+/g, '_')}.jpg`,
        confidence: options.confidence ?? 0.9,
        alternatives: [],
      },
    },
  };
}

describe('yard almanac', () => {
  it('counts repeat sightings and keeps the first and latest dates per species', () => {
    const summary = buildYardSummary([
      sighting('run_1', 'Northern cardinal', '2026-12-28T08:00:00.000Z', { confidence: 0.8 }),
      sighting('run_2', 'Blue jay', '2026-12-28T09:00:00.000Z'),
      sighting('run_3', 'Northern cardinal', '2026-12-29T08:00:00.000Z', { confidence: 0.95 }),
    ]);
    expect(summary.scope).toBe('shared');
    expect(summary.speciesCount).toBe(2);
    expect(summary.sightings).toBe(3);
    expect(summary.species[0]).toMatchObject({
      commonName: 'Northern cardinal',
      count: 2,
      firstSeen: '2026-12-28T08:00:00.000Z',
      lastSeen: '2026-12-29T08:00:00.000Z',
      firstRunId: 'run_1',
      latestRunId: 'run_3',
      bestConfidence: 0.95,
    });
    expect(summary.timeline.map((item) => item.runId)).toEqual(['run_3', 'run_2', 'run_1']);
  });

  it('keeps signed-in yard memory separate from the shared anonymous yard', () => {
    const runs = [
      sighting('run_shared', 'Blue jay', '2026-12-28T08:00:00.000Z'),
      sighting('run_sameer', 'Northern cardinal', '2026-12-28T09:00:00.000Z', { observer: { id: 'user_sameer', email: 'sameer@example.com', name: 'Sameer' } }),
      sighting('run_other', 'Mallard', '2026-12-28T10:00:00.000Z', { observer: { id: 'user_other', email: 'other@example.com', name: 'Other' } }),
    ];
    const shared = buildYardSummary(runs);
    const personal = buildYardSummary(runs, { observerId: 'user_sameer', observerName: 'Sameer' });
    expect(shared.scope).toBe('shared');
    expect(shared.species.map((item) => item.commonName)).toEqual(['Blue jay']);
    expect(personal.scope).toBe('personal');
    expect(personal.observerName).toBe('Sameer');
    expect(personal.species.map((item) => item.commonName)).toEqual(['Northern cardinal']);
  });

  it('ignores incomplete and failed flights', () => {
    const failed = { ...sighting('run_failed', 'Blue jay', '2026-12-28T08:00:00.000Z'), status: 'error' as const, answer: undefined };
    const pending = { ...sighting('run_pending', 'Blue jay', '2026-12-28T09:00:00.000Z'), status: 'flocking' as const, answer: undefined };
    const summary = buildYardSummary([failed, pending]);
    expect(summary.sightings).toBe(0);
    expect(summary.species).toEqual([]);
  });

  it('marks the first sighting as new and counts repeat visits at the time of the run', () => {
    const first = sighting('run_1', 'Northern cardinal', '2026-12-28T08:00:00.000Z');
    const second = sighting('run_2', 'Northern cardinal', '2026-12-29T08:00:00.000Z');
    const later = sighting('run_3', 'Northern cardinal', '2026-12-30T08:00:00.000Z');
    const summary = buildYardSummary([first, second, later]);
    expect(noveltyForRun(summary, first)).toMatchObject({ count: 1, isNew: true, firstSeen: first.createdAt });
    expect(noveltyForRun(summary, second)).toMatchObject({ count: 2, isNew: false, firstSeen: first.createdAt });
    expect(noveltyForRun(summary, later)).toMatchObject({ count: 3, isNew: false });
  });

  it('uses the observer scope when summarizing a single run', () => {
    const personalRun = sighting('run_personal', 'Northern cardinal', '2026-12-29T08:00:00.000Z', {
      observer: { id: 'user_sameer', email: 'sameer@example.com', name: 'Sameer' },
    });
    const runs = [
      sighting('run_shared', 'Northern cardinal', '2026-12-28T08:00:00.000Z'),
      personalRun,
    ];
    const summary = yardSummaryForRun(runs, personalRun);
    expect(summary.scope).toBe('personal');
    expect(noveltyForRun(summary, personalRun)).toMatchObject({ count: 1, isNew: true });
  });
});
