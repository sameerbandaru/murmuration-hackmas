import type { YardSummary } from './yard.js';

export interface BriefingHighlights {
  speciesCount: number;
  sightings: number;
  firstSightings: Array<{ commonName: string; firstSeen: string; count: number }>;
  repeatVisitors: Array<{ commonName: string; count: number; lastSeen: string }>;
  watchlistTargets: string[];
  watchlistHits: Array<{ commonName: string; date: string }>;
}

export function buildBriefingHighlights(
  summary: YardSummary,
  watchlistTargets: string[],
): BriefingHighlights {
  const firstSightings = [...summary.species]
    .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen))
    .slice(0, 5)
    .map((item) => ({ commonName: item.commonName, firstSeen: item.firstSeen, count: item.count }));
  const repeatVisitors = summary.species
    .filter((item) => item.count > 1)
    .sort((a, b) => (b.count - a.count) || b.lastSeen.localeCompare(a.lastSeen))
    .slice(0, 5)
    .map((item) => ({ commonName: item.commonName, count: item.count, lastSeen: item.lastSeen }));
  const wanted = new Set(watchlistTargets.map((target) => target.trim().toLowerCase()));
  const hitBySpecies = new Map<string, { commonName: string; date: string }>();
  for (const sighting of summary.timeline) {
    if (!wanted.has(sighting.commonName.trim().toLowerCase())) continue;
    const existing = hitBySpecies.get(sighting.commonName);
    if (!existing || sighting.createdAt > existing.date) {
      hitBySpecies.set(sighting.commonName, { commonName: sighting.commonName, date: sighting.createdAt });
    }
  }
  return {
    speciesCount: summary.speciesCount,
    sightings: summary.sightings,
    firstSightings,
    repeatVisitors,
    watchlistTargets: [...watchlistTargets],
    watchlistHits: [...hitBySpecies.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
  };
}

export function briefingDateLabel(date = new Date()): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function briefingPrompt(highlights: BriefingHighlights, boxDigest: string, memoryDigest: string, dateLabel: string): string {
  const firsts = highlights.firstSightings.length
    ? highlights.firstSightings.map((item) => `${item.commonName} (first seen ${item.firstSeen.slice(0, 10)}, ${item.count} sighting${item.count === 1 ? '' : 's'})`).join('; ')
    : 'None yet.';
  const repeats = highlights.repeatVisitors.length
    ? highlights.repeatVisitors.map((item) => `${item.commonName} (${item.count} sightings, last seen ${item.lastSeen.slice(0, 10)})`).join('; ')
    : 'None yet.';
  const targets = highlights.watchlistTargets.length ? highlights.watchlistTargets.join(', ') : 'None set.';
  const hits = highlights.watchlistHits.length
    ? highlights.watchlistHits.map((item) => `${item.commonName} (seen ${item.date.slice(0, 10)})`).join('; ')
    : 'None yet.';
  return `You are the voice of a personal backyard-birding flock giving the daily spoken yard briefing for ${dateLabel}.
Use only the yard almanac, watchlist, Box field notes, and Pinecone memories below. Do not invent species, dates, or sightings.

Yard almanac: ${highlights.speciesCount} species remembered across ${highlights.sightings} sightings.
First sightings (newest first): ${firsts}
Repeat visitors: ${repeats}
Watchlist targets: ${targets}
Watchlist hits: ${hits}

Recent Box field notes:
${boxDigest}

Recent Pinecone memories:
${memoryDigest}

Write a 3 to 5 sentence spoken briefing (about 75 to 110 words) that:
1. Opens with today's date and the yard totals.
2. Calls out at least one first sighting when any exist, naming the species and its first-seen date.
3. Calls out repeat visitors when any exist, with their sighting counts.
4. Covers the watchlist. If a target was seen, celebrate the hit. If targets are still unseen, name one target to watch for today.
5. Ends with one thing to watch for in the yard today.
Plain spoken English, warm but concise, no markdown, no bullet points.
Return JSON: {"briefing":"..."}`;
}
