import type { Source } from '../shared/types.js';

export const DEMO_QUESTION = 'What can starling murmurations teach me about building a multi-agent research system?';

export const DEMO_SOURCES: Source[] = [
  {
    id: 'demo_field_note',
    title: 'My field note — why I want a flock, not a chatbot',
    kind: 'demo',
    text: `I am prototyping a personal research agent. A single assistant often gives me one confident answer and hides the loose ends. I want several investigators to explore in parallel, leave useful traces for one another, and disagree in public. The system should remember what it learned on my last question instead of starting from zero. I care about cited evidence, visible uncertainty, and the ability to inspect why the flock reached a conclusion. I am also fascinated by starlings: thousands of birds turning without a leader, yet the flock holds together.`,
  },
  {
    id: 'demo_starling',
    title: 'Wikipedia — Common starling',
    url: 'https://en.wikipedia.org/wiki/Common_starling',
    kind: 'demo',
    text: `Common starlings are highly social and form large flocks outside the breeding season. Their dusk gatherings can contain thousands of birds and are called murmurations. The flock changes shape rapidly as birds respond to neighbours. A leading explanation is that local coordination helps starlings evade predators: a falcon cannot easily single out one target when the flock turns, splits, and reforms. The spectacle looks centrally choreographed, but the coordination can emerge from birds reacting to nearby birds rather than following one commander.`,
  },
  {
    id: 'demo_boids',
    title: 'Craig Reynolds — Boids and local rules',
    url: 'https://www.red3d.com/cwr/boids/',
    kind: 'demo',
    text: `Craig Reynolds' boids model describes flocking with three local steering rules: separation avoids crowding neighbours, alignment steers toward the average heading of neighbours, and cohesion moves toward the average position of neighbours. Complex group motion emerges without a global choreographer. The model is a useful design metaphor: local rules, fast feedback, and limited individual perception can produce coordinated collective behaviour. It does not prove that real starlings use exactly these three rules, but it gives engineers a testable starting point.`,
  },
  {
    id: 'demo_pinecone',
    title: 'Pinecone — Hybrid search and the Documents API',
    url: 'https://docs.pinecone.io/guides/search/hybrid-search',
    kind: 'demo',
    text: `Pinecone's Documents API can combine semantic ranking with full-text ranking in one search. Semantic scoring finds passages with related meaning even when wording differs. Full-text scoring preserves exact terms, names, and rare phrases that embeddings can blur. Reciprocal rank fusion merges the separate rankings, so an item ranked highly by either signal can surface. Metadata filters scope a query to a run, agent, or kind of memory. Hosted embedding and reranking keep the retrieval pipeline inside Pinecone. This makes the database a shared memory layer where agents can write findings and retrieve one another's work.`,
  },
  {
    id: 'demo_safety',
    title: 'My design constraint — disagreement is a feature',
    kind: 'demo',
    text: `I do not want the agents to vote and hide the minority view. If one investigator finds a contradiction, the final note should preserve it. I want claims linked to sources, confidence shown separately from relevance, and a way to ask the memory what changed since the previous flight. A useful flock should be able to say: here is the answer, here is the evidence, and here is where we still disagree.`,
  },
];