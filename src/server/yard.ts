import type { Run } from '../shared/types.js';

export interface YardSighting {
  runId: string;
  commonName: string;
  scientificName: string;
  createdAt: string;
  confidence: number;
  image?: string;
}

export interface YardSpecies {
  commonName: string;
  scientificName: string;
  image?: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  firstRunId: string;
  latestRunId: string;
  bestConfidence: number;
}

export interface YardSummary {
  scope: 'personal' | 'shared';
  observerName?: string;
  speciesCount: number;
  sightings: number;
  species: YardSpecies[];
  timeline: YardSighting[];
}

export interface YardNovelty {
  count: number;
  isNew: boolean;
  firstSeen: string;
  scope: 'personal' | 'shared';
}

function completedSightings(runs: Run[], observerId?: string): YardSighting[] {
  const scoped = runs.filter((run) => {
    if (run.status !== 'done' || !run.answer?.identification) return false;
    // signed-in yards and the shared anonymous yard keep separate memories
    return observerId ? run.observer?.id === observerId : !run.observer;
  });
  return scoped
    .map((run) => {
      const id = run.answer!.identification!;
      return {
        runId: run.id,
        commonName: id.commonName,
        scientificName: id.scientificName,
        createdAt: run.createdAt,
        confidence: run.answer!.confidence,
        image: id.image,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function buildYardSummary(
  runs: Run[],
  options: { observerId?: string; observerName?: string } = {},
): YardSummary {
  const timeline = completedSightings(runs, options.observerId);
  const bySpecies = new Map<string, YardSpecies>();
  for (const sighting of [...timeline].reverse()) {
    const key = sighting.commonName.trim().toLowerCase();
    const existing = bySpecies.get(key);
    if (!existing) {
      bySpecies.set(key, {
        commonName: sighting.commonName,
        scientificName: sighting.scientificName,
        image: sighting.image,
        count: 1,
        firstSeen: sighting.createdAt,
        lastSeen: sighting.createdAt,
        firstRunId: sighting.runId,
        latestRunId: sighting.runId,
        bestConfidence: sighting.confidence,
      });
      continue;
    }
    existing.count += 1;
    existing.lastSeen = sighting.createdAt;
    existing.latestRunId = sighting.runId;
    existing.bestConfidence = Math.max(existing.bestConfidence, sighting.confidence);
    if (!existing.image && sighting.image) existing.image = sighting.image;
  }
  const species = [...bySpecies.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.lastSeen.localeCompare(a.lastSeen);
  });
  return {
    scope: options.observerId ? 'personal' : 'shared',
    observerName: options.observerName,
    speciesCount: species.length,
    sightings: timeline.length,
    species,
    timeline,
  };
}

export function noveltyForRun(summary: YardSummary, run: Run): YardNovelty | null {
  const id = run.answer?.identification;
  if (!id) return null;
  const earlier = summary.timeline
    .filter((sighting) => sighting.commonName === id.commonName && sighting.createdAt <= run.createdAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!earlier.length) return null;
  return {
    count: earlier.length,
    isNew: earlier.length === 1,
    firstSeen: earlier[0].createdAt,
    scope: summary.scope,
  };
}

export function yardSummaryForRun(runs: Run[], run: Run): YardSummary {
  return buildYardSummary(
    runs,
    run.observer ? { observerId: run.observer.id, observerName: run.observer.name } : {},
  );
}
