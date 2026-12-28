import { nanoid } from 'nanoid';
import { z } from 'zod';
import type {
  AgentId,
  Answer,
  MemoryHit,
  Run,
  Source,
  Trace,
} from '../shared/types.js';
import { AGENTS } from '../shared/types.js';
import { generateJSON, jsonOnly } from './llm.js';
import type { PineconeMemory } from './pinecone.js';
import { publish, touch } from './runStore.js';

const findingSchema = z.object({
  title: z.string().min(3).max(140),
  text: z.string().min(20).max(1400),
  kind: z.enum(['evidence', 'inference']),
  confidence: z.number().min(0).max(1),
  sourceIds: z.array(z.string()).default([]),
  tags: z.array(z.string()).max(5).default([]),
});

const findingsSchema = z.object({
  findings: z.array(findingSchema).min(1).max(4),
});

const responseSchema = z.object({
  responses: z.array(z.object({
    parentId: z.string(),
    title: z.string().min(3).max(140),
    text: z.string().min(20).max(1400),
    kind: z.enum(['challenge', 'evidence', 'inference']),
    confidence: z.number().min(0).max(1),
    sourceIds: z.array(z.string()).default([]),
    tags: z.array(z.string()).max(5).default([]),
  })).min(1).max(3),
});

const answerSchema = z.object({
  summary: z.string().min(40).max(1800),
  points: z.array(z.object({
    text: z.string().min(15).max(700),
    citationIds: z.array(z.string()).default([]),
  })).min(2).max(5),
  disagreements: z.array(z.object({
    text: z.string().min(10).max(600),
    traceIds: z.array(z.string()).default([]),
  })).max(3).default([]),
  confidence: z.number().min(0).max(1),
  memoryNote: z.string().max(400).optional(),
});

const now = () => new Date().toISOString();
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function sourceDigest(sources: Source[]): string {
  return sources.map((source) =>
    `[${source.id}] ${source.title}${source.url ? ` (${source.url})` : ''}\n${source.text.slice(0, 2400)}`
  ).join('\n\n---\n\n');
}

function traceDigest(traces: Trace[]): string {
  return traces.map((trace) =>
    `[${trace.id}] ${trace.agent}/${trace.kind} confidence=${trace.confidence.toFixed(2)} sources=${trace.sourceIds.join(',') || 'none'}\n${trace.title}: ${trace.text}`
  ).join('\n\n');
}

function hitToTrace(hit: MemoryHit, runId: string): Trace {
  const fields = hit.fields;
  const agent = typeof fields.agent === 'string' && fields.agent in AGENTS ? fields.agent as AgentId : 'system';
  const kind = typeof fields.kind === 'string' ? fields.kind as Trace['kind'] : 'memory';
  return {
    id: hit.id,
    runId,
    agent,
    kind,
    title: String(fields.title || 'Recalled memory'),
    text: String(fields.body || fields.text || ''),
    confidence: Number(fields.confidence || 0.5),
    sourceIds: Array.isArray(fields.source_ids) ? fields.source_ids.map(String) : [],
    parentIds: Array.isArray(fields.parent_ids) ? fields.parent_ids.map(String) : [],
    tags: Array.isArray(fields.tags) ? fields.tags.map(String) : [],
    createdAt: String(fields.created_at || now()),
    score: hit.score ?? undefined,
    semanticRank: hit.semanticRank,
    lexicalRank: hit.lexicalRank,
  };
}

function validSourceIds(ids: string[], sources: Source[]): string[] {
  const valid = new Set(sources.map((source) => source.id));
  return [...new Set(ids.filter((id) => valid.has(id)))];
}

function status(run: Run, value: Run['status'], message: string): void {
  run.status = value;
  touch(run);
  publish(run.id, 'status', { status: value, message, stats: run.stats });
}

function addTrace(run: Run, trace: Trace): void {
  run.traces.push(trace);
  touch(run);
  publish(run.id, 'trace', trace);
}

function syncStats(run: Run, memory: PineconeMemory): void {
  run.stats.pineconeReads = memory.reads;
  run.stats.pineconeWrites = memory.writes;
  touch(run);
  publish(run.id, 'stats', run.stats);
}

async function recallPriorMemory(run: Run, memory: PineconeMemory): Promise<Trace[]> {
  let hits: MemoryHit[] = [];
  try {
    hits = await memory.search({ query: run.question, topK: 8, excludeRunId: run.id });
  } catch {
    hits = await memory.search({ query: run.question, topK: 8 });
  }
  const prior = hits
    .filter((hit) => hit.fields.run_id !== run.id)
    .slice(0, 5)
    .map((hit) => hitToTrace(hit, run.id));
  run.stats.recalledMemories = prior.length;
  return prior;
}

async function investigate(run: Run, agent: AgentId, sources: Source[], prior: Trace[]): Promise<Trace[]> {
  const profile = AGENTS[agent];
  const prompt = jsonOnly(`You are ${profile.name}, one investigator in a flock of personal research agents.
Your specialty: ${profile.role}

Question: ${run.question}

Sources you may cite:
${sourceDigest(sources)}

Relevant memories from earlier flights:
${prior.length ? traceDigest(prior) : 'No earlier memories yet.'}

Produce exactly 3 atomic findings. Each finding must be specific, useful, and grounded in the supplied sources or clearly labelled as an inference. Do not repeat generic definitions. Look for non-obvious connections and implications.
Return JSON in this shape:
{"findings":[{"title":"short title","text":"one or two precise sentences","kind":"evidence|inference","confidence":0.0,"sourceIds":["source id"],"tags":["short tag"]}]}`);

  const result = await generateJSON(prompt, findingsSchema);
  return result.findings.map((finding) => ({
    id: `tr_${nanoid(10)}`,
    runId: run.id,
    agent,
    kind: finding.kind,
    title: finding.title,
    text: finding.text,
    confidence: clamp(finding.confidence),
    sourceIds: validSourceIds(finding.sourceIds, sources),
    parentIds: [],
    tags: finding.tags.map((tag) => tag.toLowerCase().slice(0, 30)),
    createdAt: now(),
  }));
}

async function crossExamine(
  run: Run,
  agent: AgentId,
  sources: Source[],
  memory: PineconeMemory,
  fallback: Trace[],
): Promise<Trace[]> {
  const profile = AGENTS[agent];
  let hits: MemoryHit[] = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      hits = await memory.search({
        query: `${run.question}\nFocus: ${profile.role}`,
        topK: 10,
        runId: run.id,
      });
      if (hits.length >= 2) break;
    } catch {
      // Fall through to the in-memory traces if indexing is still catching up.
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  let candidates = hits.map((hit) => hitToTrace(hit, run.id));
  if (candidates.length < 2) candidates = fallback;
  const other = candidates.filter((trace) => trace.agent !== agent).slice(0, 8);
  if (!other.length) return [];

  const prompt = jsonOnly(`You are ${profile.name}, cross-examining the flock's shared Pinecone memory.
Your specialty: ${profile.role}
Question: ${run.question}

These traces were retrieved with hybrid semantic + full-text search:
${traceDigest(other)}

Sources available for citation:
${sourceDigest(sources)}

Respond to 1 or 2 traces from OTHER agents. Challenge an unsupported leap, add a crucial counterexample, or connect two findings. Do not merely agree. Reference the exact parentId. Preserve useful disagreement.
Return JSON:
{"responses":[{"parentId":"trace id","title":"short title","text":"precise response","kind":"challenge|evidence|inference","confidence":0.0,"sourceIds":["source id"],"tags":["short tag"]}]}`);

  const result = await generateJSON(prompt, responseSchema);
  const validParents = new Set(other.map((trace) => trace.id));
  return result.responses
    .filter((response) => validParents.has(response.parentId))
    .map((response) => ({
      id: `tr_${nanoid(10)}`,
      runId: run.id,
      agent,
      kind: response.kind,
      title: response.title,
      text: response.text,
      confidence: clamp(response.confidence),
      sourceIds: validSourceIds(response.sourceIds, sources),
      parentIds: [response.parentId],
      tags: response.tags.map((tag) => tag.toLowerCase().slice(0, 30)),
      createdAt: now(),
    }));
}

async function synthesize(
  run: Run,
  sources: Source[],
  traces: Trace[],
  prior: Trace[],
  memory: PineconeMemory,
): Promise<Answer> {
  let ranked = traces;
  try {
    const ranking = await memory.rerank(run.question, traces, Math.min(10, traces.length));
    const byId = new Map(traces.map((trace) => [trace.id, trace]));
    const reranked = ranking.map((item) => byId.get(item.id)).filter(Boolean) as Trace[];
    if (reranked.length) ranked = reranked;
  } catch {
    ranked = [...traces].sort((a, b) => b.confidence - a.confidence).slice(0, 10);
  }

  const prompt = jsonOnly(`You are the editor of a flock of research agents. Turn their traces into one personal, useful answer.
Question: ${run.question}

Sources:
${sourceDigest(sources)}

Most relevant flock traces (reranked):
${traceDigest(ranked)}

Earlier memories recalled for this question:
${prior.length ? traceDigest(prior) : 'None.'}

Write a direct answer, not a description of your process. Preserve real disagreement instead of forcing consensus. Do not invent facts or citations. Cite source IDs in points. Mention earlier memory only if it genuinely changes or reinforces the answer.
Return JSON:
{"summary":"2-4 sentence answer","points":[{"text":"key insight","citationIds":["source id"]}],"disagreements":[{"text":"unresolved tension","traceIds":["trace id"]}],"confidence":0.0,"memoryNote":"optional note about what earlier flights contributed"}`);

  const result = await generateJSON(prompt, answerSchema);
  const citedSourceIds = new Set<string>();
  for (const point of result.points) {
    for (const id of validSourceIds(point.citationIds, sources)) citedSourceIds.add(id);
  }
  if (!citedSourceIds.size) {
    for (const trace of ranked.slice(0, 5)) {
      for (const id of trace.sourceIds) citedSourceIds.add(id);
    }
  }
  const citations = sources
    .filter((source) => citedSourceIds.has(source.id))
    .map((source) => ({
      id: source.id,
      title: source.title,
      url: source.url,
      quote: source.text.slice(0, 220),
    }));

  const validTraceIds = new Set(traces.map((trace) => trace.id));
  return {
    summary: result.summary,
    points: result.points.map((point) => ({
      text: point.text,
      citationIds: validSourceIds(point.citationIds, sources),
    })),
    disagreements: result.disagreements.map((item) => ({
      text: item.text,
      traceIds: item.traceIds.filter((id) => validTraceIds.has(id)),
    })),
    confidence: clamp(result.confidence),
    citations,
    memoryNote: result.memoryNote || (prior.length ? `Recalled ${prior.length} relevant traces from earlier flights.` : undefined),
  };
}

function fallbackAnswer(run: Run, sources: Source[], traces: Trace[], prior: Trace[]): Answer {
  const ranked = [...traces].sort((a, b) => b.confidence - a.confidence);
  const top = ranked.slice(0, 3);
  const citedIds = [...new Set(top.flatMap((trace) => trace.sourceIds))];
  const citations = sources
    .filter((source) => citedIds.includes(source.id))
    .map((source) => ({
      id: source.id,
      title: source.title,
      url: source.url,
      quote: source.text.slice(0, 220),
    }));
  return {
    summary: top.map((trace) => trace.text).join(' ').slice(0, 1200) || 'The flock gathered evidence but could not compose a full synthesis.',
    points: top.map((trace) => ({ text: trace.text, citationIds: trace.sourceIds })),
    disagreements: traces
      .filter((trace) => trace.kind === 'challenge')
      .slice(0, 2)
      .map((trace) => ({ text: trace.text, traceIds: [trace.id, ...trace.parentIds] })),
    confidence: Math.max(0.3, (top.reduce((sum, trace) => sum + trace.confidence, 0) / Math.max(1, top.length)) - 0.15),
    citations,
    memoryNote: prior.length
      ? `The model was busy, so this note was assembled directly from the strongest traces. ${prior.length} earlier memories were also recalled.`
      : 'The model was busy, so this note was assembled directly from the strongest traces.',
  };
}

export async function runFlock(run: Run, memory: PineconeMemory): Promise<void> {
  try {
    if (!memory.configured) {
      throw new Error('Pinecone is not connected. Add the Pinecone connector to this Sprite, then try again.');
    }

    status(run, 'gathering', 'The flock is reading your sources.');
    await memory.ensureIndex();

    status(run, 'recalling', 'Searching Pinecone for useful memories from earlier flights.');
    const prior = await recallPriorMemory(run, memory);
    for (const trace of prior) {
      run.traces.push({ ...trace, id: `recall_${trace.id}` });
    }
    syncStats(run, memory);

    status(run, 'flocking', 'Three agents are investigating in parallel.');
    const agentIds = Object.keys(AGENTS) as AgentId[];
    const settled = await Promise.allSettled(
      agentIds.map((agent) => investigate(run, agent, run.sources, prior))
    );
    const firstRound = settled.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
    if (!firstRound.length) {
      const reason = settled.find((result) => result.status === 'rejected') as PromiseRejectedResult | undefined;
      throw new Error(`All investigators failed: ${reason?.reason instanceof Error ? reason.reason.message : 'model unavailable'}`);
    }
    for (const trace of firstRound) addTrace(run, trace);

    await memory.upsertTraces(firstRound, run.question);
    syncStats(run, memory);
    status(run, 'cross-examining', 'The flock is querying Pinecone and challenging its own findings.');
    await memory.waitForDocuments(firstRound.map((trace) => trace.id));

    const crossSettled = await Promise.allSettled(
      agentIds.map((agent) => crossExamine(run, agent, run.sources, memory, firstRound))
    );
    const secondRound = crossSettled.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
    for (const trace of secondRound) addTrace(run, trace);
    if (secondRound.length) {
      await memory.upsertTraces(secondRound, run.question);
      await memory.waitForDocuments(secondRound.map((trace) => trace.id));
    }
    syncStats(run, memory);

    status(run, 'synthesizing', 'Reranking the flock’s traces and preserving the dissent.');
    const allFindings = [...firstRound, ...secondRound];
    let answer: Answer;
    try {
      answer = await synthesize(run, run.sources, allFindings, prior, memory);
    } catch {
      publish(run.id, 'status', {
        status: 'synthesizing',
        message: 'The model is busy; preserving the strongest traces directly.',
        stats: run.stats,
      });
      answer = fallbackAnswer(run, run.sources, allFindings, prior);
    }
    const usedSourceIds = [...new Set(answer.citations.map((citation) => citation.id))];
    const synthesisTrace: Trace = {
      id: `tr_${nanoid(10)}`,
      runId: run.id,
      agent: 'system',
      kind: 'synthesis',
      title: 'Flock synthesis',
      text: answer.summary,
      confidence: answer.confidence,
      sourceIds: usedSourceIds,
      parentIds: [...firstRound, ...secondRound].slice(0, 12).map((trace) => trace.id),
      tags: ['synthesis'],
      createdAt: now(),
    };
    addTrace(run, synthesisTrace);
    await memory.upsertTraces([synthesisTrace], run.question);
    syncStats(run, memory);

    run.answer = answer;
    run.status = 'done';
    touch(run);
    publish(run.id, 'answer', answer);
    publish(run.id, 'status', { status: 'done', message: 'The flock has landed.', stats: run.stats });
  } catch (error) {
    run.status = 'error';
    run.error = error instanceof Error ? error.message : 'Unknown error';
    touch(run);
    publish(run.id, 'error', { message: run.error });
    publish(run.id, 'status', { status: 'error', message: run.error, stats: run.stats });
  }
}

export { answerSchema };