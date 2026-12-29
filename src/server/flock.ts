import { nanoid } from 'nanoid';
import { z } from 'zod';
import type {
  AgentId,
  Answer,
  Citation,
  Identification,
  MemoryHit,
  Run,
  Source,
  Trace,
} from '../shared/types.js';
import { AGENTS } from '../shared/types.js';
import type { BirdGuide } from './birds.js';
import { archiveFieldNote, recentJournalNotes } from './box.js';
import { generateJSON, jsonOnly } from './llm.js';
import type { PineconeMemory } from './pinecone.js';
import { publish, touch } from './runStore.js';
import { watchlistHit } from './watchlist.js';

const findingSchema = z.object({
  title: z.string().catch('Finding'),
  text: z.string().catch('The model did not return a usable finding.'),
  kind: z.enum(['evidence', 'inference', 'challenge']).catch('inference'),
  confidence: z.coerce.number().min(0).max(1).catch(0.6),
  sourceIds: z.array(z.string()).catch([]),
  tags: z.array(z.string()).catch([]),
});

const findingsSchema = z.object({
  findings: z.array(findingSchema).catch([]),
});

const responseSchema = z.object({
  responses: z.array(z.object({
    parentId: z.string().catch(''),
    title: z.string().catch('Response'),
    text: z.string().catch('The model did not return a usable response.'),
    kind: z.enum(['challenge', 'evidence', 'inference']).catch('inference'),
    confidence: z.coerce.number().min(0).max(1).catch(0.6),
    sourceIds: z.array(z.string()).catch([]),
    tags: z.array(z.string()).catch([]),
  })).catch([]),
});

const followUpSchema = z.object({
  answer: z.string().catch(''),
});

const answerSchema = z.object({
  commonName: z.string().catch(''),
  scientificName: z.string().catch(''),
  confidence: z.coerce.number().min(0).max(1).catch(0.65),
  summary: z.string().catch(''),
  points: z.array(z.object({
    text: z.string().catch(''),
    citationIds: z.array(z.string()).catch([]),
  })).catch([]),
  alternatives: z.array(z.object({
    commonName: z.string().catch(''),
    reason: z.string().catch(''),
  })).catch([]),
  disagreements: z.array(z.object({
    text: z.string().catch(''),
    traceIds: z.array(z.string()).catch([]),
  })).catch([]),
  memoryNote: z.string().optional().catch(undefined),
});

const now = () => new Date().toISOString();
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function fmtRank(value: number | null | undefined): string {
  return value ? String(value) : '—';
}

function sourceDigest(sources: Source[]): string {
  return sources.map((source) => {
    const r = source.ranks || {};
    const rankText = [
      r.rerank ? `rerank #${fmtRank(r.rerank)}` : '',
      r.semantic ? `hosted-semantic #${r.semantic}` : '',
      r.lexical ? `bm25 #${r.lexical}` : '',
      r.gemini ? `gemini-text #${r.gemini}` : '',
      r.audio ? `audio-vector #${r.audio}` : '',
      r.image ? `photo-vector #${r.image}` : '',
    ].filter(Boolean).join(', ');
    const audio = source.audio?.length
      ? `\nField recordings: ${source.audio.map((a) => `${a.title || a.url} (${a.credit || 'unknown recordist'}, ${a.license || 'see source'})`).join('; ')}`
      : '';
    return `[${source.id}] ${source.title}${source.url ? ` (${source.url})` : ''}${rankText ? ` — retrieval: ${rankText}` : ''}${audio}\n${source.text.slice(0, 450)}`;
  }).join('\n\n---\n\n');
}

function traceDigest(traces: Trace[], maxText = 420): string {
  return traces.map((trace) =>
    `[${trace.id}] ${trace.agent}/${trace.kind} confidence=${trace.confidence.toFixed(2)} sources=${trace.sourceIds.join(',') || 'none'}\n${trace.title}: ${trace.text.slice(0, maxText)}`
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

export function validSourceIds(ids: string[], sources: Source[]): string[] {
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
    try { hits = await memory.search({ query: run.question, topK: 8 }); } catch { hits = []; }
  }
  const prior = hits
    .filter((hit) => hit.fields.run_id !== run.id)
    .slice(0, 5)
    .map((hit) => hitToTrace(hit, run.id));
  run.stats.recalledMemories = prior.length;
  return prior;
}

async function investigate(run: Run, agent: AgentId, sources: Source[], prior: Trace[], boxJournal: string): Promise<Trace[]> {
  const profile = AGENTS[agent];
  const lens: Record<AgentId, string> = {
    scout: 'Focus on field marks and vocalizations: colors, crest, bill shape, tail, size, song and call. Name the single strongest candidate and the exact marks that support it. Cite the source IDs that carry those marks.',
    skeptic: 'Hunt for confusion species and weak reasoning. Argue why the leading candidate might be wrong, which lookalike fits better, and what evidence would settle the identification. Challenge unsupported leaps; do not agree just to agree.',
    weaver: 'Connect habitat, range, season, behavior, and any earlier memories from this yard. Explain how context changes the ranking and whether a prior sighting makes one candidate more plausible.',
  };

  const prompt = jsonOnly(`You are ${profile.name}, one investigator in a flock of backyard-birding agents.
Your specialty: ${profile.role}

A person described a bird they saw or heard in their yard${run.audioUrl ? ' and attached a short recording of its sound' : ''}${run.imageUrl ? ' and attached a photo' : ''}.
Their field note: "${run.question}"
${run.watchlist?.length ? `The observer's yard watchlist targets: ${run.watchlist.join(', ')}. Note a target match only when the field marks support it.` : ''}

Pinecone retrieved these candidate species from a curated North American bird field guide using BM25 full-text, hosted llama embeddings, Gemini multimodal embeddings (text, audio, photo), and bge reranking. The candidates are ordered by the retrieval pipeline — but the ordering is evidence, not a verdict.
${sourceDigest(sources.slice(0, 4))}
${agent === 'weaver' ? `
Relevant memories from earlier flights in this yard:
${prior.length ? traceDigest(prior.slice(0, 2), 240) : 'No earlier memories yet.'}

Earlier field notes archived in this yard's Box journal:
${boxJournal ? boxJournal.slice(0, 450) : 'No earlier Box field notes yet.'}
` : ''}
Your lens: ${lens[agent]}

Produce exactly 3 atomic findings. Each finding must be specific, grounded in the supplied candidate evidence or clearly labelled as an inference. Do not invent species outside the candidate list. Cite source IDs in sourceIds.
Return JSON in this shape:
{"findings":[{"title":"short title","text":"one or two precise sentences","kind":"evidence|inference","confidence":0.0,"sourceIds":["species_..."],"tags":["short tag"]}]}`);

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
  for (let attempt = 0; attempt < 2; attempt++) {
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
    if (attempt < 1) await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  let candidates = hits.map((hit) => hitToTrace(hit, run.id));
  if (candidates.length < 2) candidates = fallback;
  const other = candidates.filter((trace) => trace.agent !== agent).slice(0, 4);
  if (!other.length) return [];

  const prompt = jsonOnly(`You are ${profile.name}, cross-examining the flock's shared Pinecone memory during a bird identification.
Your specialty: ${profile.role}
The person's field note: "${run.question}"

These traces were retrieved from Pinecone with hybrid semantic + full-text search:
${traceDigest(other, 260)}

Candidate species still on the table:
${sources.map((source) => `[${source.id}] ${source.title}`).join('\n')}

Respond to 1 or 2 traces from OTHER agents. Challenge an unsupported identification leap, add a confusion-species counterexample, or connect two findings. Do not merely agree. Reference the exact parentId. Preserve useful disagreement.
Return JSON:
{"responses":[{"parentId":"trace id","title":"short title","text":"precise response","kind":"challenge|evidence|inference","confidence":0.0,"sourceIds":["species_..."],"tags":["short tag"]}]}`);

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

export function findSource(commonName: string, scientificName: string, sources: Source[]): Source | undefined {
  const cn = commonName.trim().toLowerCase();
  const sn = scientificName.trim().toLowerCase();
  return sources.find((source) => {
    const titleName = source.title.split(' (')[0].trim().toLowerCase();
    return titleName === cn || (sn && (source.scientificName || '').toLowerCase() === sn);
  }) || sources.find((source) => {
    const titleName = source.title.split(' (')[0].trim().toLowerCase();
    return cn.length > 3 && (titleName.includes(cn) || cn.includes(titleName));
  });
}

function toCitation(source: Source): Citation {
  return {
    id: source.id,
    title: source.title,
    url: source.url,
    quote: source.text.slice(0, 240),
    image: source.image,
    scientificName: source.scientificName,
    audio: source.audio,
  };
}

export function buildIdentification(
  chosen: Source,
  alternatives: Array<{ commonName: string; reason: string }>,
  confidence: number,
  sources: Source[],
): Identification {
  const alt = alternatives.map((item) => {
    const match = findSource(item.commonName, '', sources);
    return {
      commonName: match ? match.title.split(' (')[0] : item.commonName,
      scientificName: match?.scientificName,
      reason: item.reason,
      image: match?.image,
    };
  });
  return {
    commonName: chosen.title.split(' (')[0],
    scientificName: chosen.scientificName || (chosen.title.match(/\(([^)]+)\)/)?.[1] || ''),
    image: chosen.image,
    wikipediaUrl: chosen.url,
    audio: chosen.audio,
    confidence,
    alternatives: alt,
  };
}

async function synthesize(
  run: Run,
  sources: Source[],
  traces: Trace[],
  prior: Trace[],
  memory: PineconeMemory,
  boxJournal: string,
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

  const prompt = jsonOnly(`You are the editor of a flock of backyard-birding agents. Turn their traces into one useful field note that identifies the bird the person saw or heard.
The person's field note: "${run.question}"
${run.watchlist?.length ? `The observer's yard watchlist targets: ${run.watchlist.join(', ')}. If the chosen species is a target, mention it in memoryNote.` : ''}

Candidate species retrieved from Pinecone (use ONLY these species; do not invent others):
${sources.map((source) => `[${source.id}] ${source.title}${source.ranks?.rerank ? ` (rerank #${source.ranks.rerank})` : ''}`).join('\n')}

Most relevant flock traces (reranked):
${traceDigest(ranked.slice(0, 6), 350)}

Earlier memories recalled for this flight:
${prior.length ? traceDigest(prior.slice(0, 2), 220) : 'None.'}

Earlier field notes archived in this yard's Box journal:
${boxJournal ? boxJournal.slice(0, 450) : 'None.'}

Pick the most likely candidate species and explain the identification. Preserve real disagreement instead of forcing consensus. Do not invent facts or citations. Cite source IDs in citationIds. Mention earlier memory only if it genuinely changes or reinforces the identification.
Return JSON:
{"commonName":"candidate common name exactly as listed","scientificName":"scientific name","confidence":0.0,"summary":"2-4 sentence identification","points":[{"text":"key field mark or reasoning","citationIds":["species_..."]}],"alternatives":[{"commonName":"another candidate","reason":"why it is less likely or still possible"}],"disagreements":[{"text":"unresolved tension","traceIds":["tr_..."]}],"memoryNote":"optional note about what earlier flights contributed"}`);

  const result = await generateJSON(prompt, answerSchema);
  if (!result.summary.trim() || !result.commonName.trim() || result.points.length === 0) {
    throw new Error('Model returned an incomplete field note');
  }
  const chosen = findSource(result.commonName, result.scientificName, sources) || sources[0];
  const citedSourceIds = new Set<string>();
  for (const point of result.points) {
    for (const id of validSourceIds(point.citationIds, sources)) citedSourceIds.add(id);
  }
  citedSourceIds.add(chosen.id);
  if (citedSourceIds.size < 2) {
    for (const source of sources.slice(0, 3)) citedSourceIds.add(source.id);
  }
  const citations = sources.filter((source) => citedSourceIds.has(source.id)).map(toCitation);

  const validTraceIds = new Set(traces.map((trace) => trace.id));
  const confidence = clamp(result.confidence);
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
    confidence,
    citations,
    memoryNote: result.memoryNote || (prior.length
      ? `Recalled ${prior.length} relevant traces from earlier flights in this yard.`
      : (boxJournal ? 'Used earlier field notes from your Box yard journal.' : undefined)),
    identification: buildIdentification(chosen, result.alternatives, confidence, sources),
  };
}

function fallbackAnswer(run: Run, sources: Source[], traces: Trace[], prior: Trace[]): Answer {
  const chosen = sources[0];
  const ranked = [...traces].sort((a, b) => b.confidence - a.confidence);
  const top = ranked.slice(0, 3);
  const citedIds = [...new Set([chosen.id, ...top.flatMap((trace) => trace.sourceIds)])];
  const citations = sources.filter((source) => citedIds.includes(source.id)).map(toCitation);
  const confidence = Math.max(0.3, (top.reduce((sum, trace) => sum + trace.confidence, 0) / Math.max(1, top.length)) - 0.15);
  return {
    summary: `The most likely match is ${chosen.title}. ${top.map((trace) => trace.text).join(' ')}`.slice(0, 1200),
    points: top.map((trace) => ({ text: trace.text, citationIds: trace.sourceIds })),
    disagreements: traces
      .filter((trace) => trace.kind === 'challenge')
      .slice(0, 2)
      .map((trace) => ({ text: trace.text, traceIds: [trace.id, ...trace.parentIds] })),
    confidence,
    citations,
    memoryNote: prior.length
      ? `The model was busy, so this note was assembled directly from the strongest traces. ${prior.length} earlier memories were also recalled.`
      : 'The model was busy, so this note was assembled directly from the strongest traces.',
    identification: buildIdentification(
      chosen,
      sources.slice(1, 4).map((source) => ({
        commonName: source.title.split(' (')[0],
        reason: 'Also surfaced by Pinecone retrieval; the flock could not fully rule it out.',
      })),
      confidence,
      sources,
    ),
  };
}

export async function runFlock(
  run: Run,
  memory: PineconeMemory,
  guide: BirdGuide,
  options: { audioBase64?: string; audioMime?: string; imageBase64?: string; imageMime?: string } = {},
): Promise<void> {
  const timing = (label: string) => console.log(`[flight ${run.id}] ${label} at ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
  const startedAt = Date.now();
  try {
    if (!memory.configured) {
      throw new Error('Pinecone is not connected. Add the Pinecone connector to this Sprite, then try again.');
    }

    status(run, 'gathering', 'The flock is reading your field note and searching the Pinecone field guide.');
    const search = await guide.search({
      text: run.question,
      audioBase64: options.audioBase64,
      audioMime: options.audioMime,
      imageBase64: options.imageBase64,
      imageMime: options.imageMime,
      topK: 6,
    });
    const sources: Source[] = search.candidates.map((candidate) => ({
      id: `species_${candidate.species_key}`,
      title: `${candidate.common_name} (${candidate.scientific_name})`,
      url: candidate.wikipedia_url,
      text: candidate.text,
      kind: 'bird',
      image: candidate.image,
      scientificName: candidate.scientific_name,
      audio: candidate.audio,
      ranks: { ...candidate.ranks, rrf: candidate.score },
    }));
    if (!sources.length) {
      throw new Error('The Pinecone field guide returned no candidates. Make sure the bird corpus has been ingested.');
    }
    run.sources = sources;
    run.stats.birdCandidates = sources.length;
    touch(run);
    timing('field guide search done');

    status(run, 'recalling', 'Checking your past yard sightings in Pinecone and your Box journal.');
    const prior = await recallPriorMemory(run, memory);
    for (const trace of prior) {
      run.traces.push({ ...trace, id: `recall_${trace.id}` });
    }
    let boxJournal = '';
    try {
      const notes = await recentJournalNotes(2);
      boxJournal = notes.map((note) => `[${note.name} | ${note.createdAt.slice(0, 10)}]\n${note.text.slice(0, 450)}`).join('\n\n---\n\n');
    } catch {
      boxJournal = '';
    }
    syncStats(run, memory);
    timing('recall and Box journal done');

    status(run, 'flocking', 'Three agents are weighing field marks, lookalikes, and habitat.');
    const agentIds = Object.keys(AGENTS) as AgentId[];
    const settled = await Promise.allSettled(
      agentIds.map((agent) => investigate(run, agent, sources, prior, boxJournal))
    );
    settled.forEach((result, index) => {
      if (result.status === 'rejected') console.error(`investigator ${agentIds[index]} failed:`, result.reason);
      else if (!result.value.length) console.error(`investigator ${agentIds[index]} returned no findings`);
    });
    const firstRound = settled.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
    if (!firstRound.length) {
      const reason = settled.find((result) => result.status === 'rejected') as PromiseRejectedResult | undefined;
      throw new Error(`All investigators failed: ${reason?.reason instanceof Error ? reason.reason.message : 'model unavailable'}`);
    }
    for (const trace of firstRound) addTrace(run, trace);
    timing('first round done');

    await memory.upsertTraces(firstRound, run.question);
    syncStats(run, memory);
    timing('first round upserted');
    status(run, 'cross-examining', 'The flock is querying shared Pinecone memory and challenging its own identification.');
    await memory.waitForDocuments(firstRound.map((trace) => trace.id));
    timing('first round indexed');

    const crossSettled = await Promise.allSettled(
      agentIds.map((agent) => crossExamine(run, agent, sources, memory, firstRound))
    );
    crossSettled.forEach((result, index) => {
      if (result.status === 'rejected') console.error(`cross-examiner ${agentIds[index]} failed:`, result.reason);
      else if (!result.value.length) console.error(`cross-examiner ${agentIds[index]} returned no responses`);
    });
    const secondRound = crossSettled.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
    for (const trace of secondRound) addTrace(run, trace);
    timing('cross-examination done');
    if (secondRound.length) {
      await memory.upsertTraces(secondRound, run.question);
      await memory.waitForDocuments(secondRound.map((trace) => trace.id));
    }
    syncStats(run, memory);
    timing('second round indexed');

    status(run, 'synthesizing', 'Reranking the flock’s traces and writing the field note.');
    const allFindings = [...firstRound, ...secondRound];
    let answer: Answer;
    try {
      answer = await synthesize(run, sources, allFindings, prior, memory, boxJournal);
      timing('synthesis done');
    } catch (error) {
      console.error('synthesis failed:', error);
      publish(run.id, 'status', {
        status: 'synthesizing',
        message: 'The model is busy; preserving the strongest traces directly.',
        stats: run.stats,
      });
      answer = fallbackAnswer(run, sources, allFindings, prior);
    }
    answer.watchlistHit = watchlistHit(answer.identification?.commonName, run.watchlist);
    run.answer = answer;
    run.answerAt = now();
    // publish the field note before archival so the observer can read it while Box catches up
    status(run, 'archiving', 'Field note ready. Archiving the note, photo, and recording to Box.');
    publish(run.id, 'answer', answer);

    const usedSourceIds = [...new Set(answer.citations.map((citation) => citation.id))];
    const synthesisTrace: Trace = {
      id: `tr_${nanoid(10)}`,
      runId: run.id,
      agent: 'system',
      kind: 'synthesis',
      title: answer.identification ? `Field note — ${answer.identification.commonName}` : 'Flock synthesis',
      text: answer.summary,
      confidence: answer.confidence,
      sourceIds: usedSourceIds,
      parentIds: allFindings.slice(0, 12).map((trace) => trace.id),
      tags: ['synthesis', ...(answer.identification ? [answer.identification.commonName.toLowerCase().replace(/\s+/g, '-')] : [])],
      createdAt: now(),
    };
    addTrace(run, synthesisTrace);
    await memory.upsertTraces([synthesisTrace], run.question);
    syncStats(run, memory);
    timing('synthesis trace indexed');

    const box = await archiveFieldNote(run, answer);
    if (box) run.box = box;
    timing('Box archive done');
    run.status = 'done';
    run.doneAt = now();
    touch(run);
    publish(run.id, 'status', { status: 'done', message: 'The flock has landed.', stats: run.stats });
  } catch (error) {
    run.status = 'error';
    run.error = error instanceof Error ? error.message : 'Unknown error';
    touch(run);
    publish(run.id, 'error', { message: run.error });
    publish(run.id, 'status', { status: 'error', message: run.error, stats: run.stats });
  }
}

export function followUpPrompt(run: Run, question: string): string {
  const answer = run.answer;
  const id = answer?.identification;
  const candidates = run.sources.map((source) => `[${source.id}] ${source.title}`).join('\n');
  const points = answer?.points.map((point) => `- ${point.text}`).join('\n') || 'None.';
  const dissent = answer?.disagreements.map((item) => `- ${item.text}`).join('\n') || 'None.';
  const traces = traceDigest(
    run.traces.filter((trace) => trace.agent !== 'system').slice(0, 8),
    220,
  );
  return jsonOnly(`You are the editor of a flock of backyard-birding agents. The person already received this field note and is asking a follow-up question.
The original field note: "${run.question}"
Identified species: ${id?.commonName || 'unknown'} (${id?.scientificName || 'unknown'}), ${Math.round((answer?.confidence || 0) * 100)} percent confidence.
Summary: ${answer?.summary || ''}
Key points:
${points}
Kept disagreement:
${dissent}
Candidate species from the Pinecone field guide (use ONLY these; do not invent others):
${candidates}
Relevant flock traces:
${traces || 'None.'}

Follow-up question: "${question.slice(0, 500)}"

Answer in 2 or 3 short sentences that can be read aloud. Ground every claim in the field note, traces, and candidate evidence. If the evidence cannot settle the question, say so and name what observation would. Do not invent facts or citations.
Return JSON: {"answer":"2-3 spoken sentences"}`);
}

export { answerSchema, followUpSchema };
