import fs from 'node:fs';
import path from 'node:path';
import type { BirdCandidate, SourceAudio, SourceRanks } from '../shared/types.js';
import type { PineconeMemory } from './pinecone.js';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const BIRDS_DIR = path.join(DATA_DIR, 'birds');
const CORPUS_FILE = path.join(BIRDS_DIR, 'corpus.json');
const SPECIES_FILE = path.join(BIRDS_DIR, 'species.json');

const BIRDS_INDEX = process.env.BIRDS_INDEX || 'murmuration-birds';
const FIELD_INDEX = process.env.FIELD_INDEX || 'murmuration-field';
const BIRDS_NAMESPACE = process.env.BIRDS_NAMESPACE || 'birds';
const EMBED_DIM = 768;

const BIRDS_SCHEMA = {
  fields: {
    text: {
      type: 'string',
      full_text_search: { language: 'en', stemming: true },
      embed: { model: 'llama-text-embed-v2' },
    },
    title: { type: 'string', full_text_search: { language: 'en', stemming: true } },
  },
};

const FIELD_SCHEMA = {
  fields: {
    text: { type: 'string', full_text_search: { language: 'en', stemming: true } },
    title: { type: 'string', full_text_search: { language: 'en', stemming: true } },
    embedding: { type: 'dense_vector', dimension: EMBED_DIM, metric: 'cosine' },
  },
};

const INCLUDE_FIELDS = [
  'text', 'title', 'doc_type', 'species_key', 'common_name', 'scientific_name',
  'image', 'wikipedia_url', 'audio_url', 'audio_title', 'audio_credit', 'audio_license', 'audio_page',
];

interface SpeciesMeta {
  key: string;
  name: string;
  sci: string;
  image?: string;
  wikipedia_url?: string;
  summary?: string;
  text?: string;
  audio: SourceAudio[];
}

interface Corpus {
  generatedAt?: string;
  speciesDocs: Array<Record<string, any>>;
  fieldDocs: Array<Record<string, any>>;
}

let corpusCache: Corpus | null = null;
let speciesCache: Map<string, SpeciesMeta> | null = null;
let speciesListCache: SpeciesMeta[] | null = null;

export function loadCorpus(): Corpus {
  if (corpusCache) return corpusCache;
  if (!fs.existsSync(CORPUS_FILE)) {
    corpusCache = { speciesDocs: [], fieldDocs: [] };
    return corpusCache;
  }
  corpusCache = JSON.parse(fs.readFileSync(CORPUS_FILE, 'utf8')) as Corpus;
  return corpusCache;
}

export function loadSpecies(): SpeciesMeta[] {
  if (speciesListCache) return speciesListCache;
  if (fs.existsSync(SPECIES_FILE)) {
    speciesListCache = JSON.parse(fs.readFileSync(SPECIES_FILE, 'utf8')) as SpeciesMeta[];
    return speciesListCache;
  }
  const corpus = loadCorpus();
  speciesListCache = corpus.speciesDocs.map((d) => ({
    key: d.species_key,
    name: d.common_name,
    sci: d.scientific_name,
    image: d.image,
    wikipedia_url: d.wikipedia_url,
    text: d.text,
    audio: d.audio_url ? [{ url: d.audio_url, title: d.audio_title, credit: d.audio_credit, license: d.audio_license, pageUrl: d.audio_page }] : [],
  }));
  return speciesListCache;
}

function speciesMap(): Map<string, SpeciesMeta> {
  if (speciesCache) return speciesCache;
  const corpus = loadCorpus();
  const meta = new Map<string, SpeciesMeta>();
  for (const d of corpus.speciesDocs) {
    meta.set(d.species_key, {
      key: d.species_key,
      name: d.common_name,
      sci: d.scientific_name,
      image: d.image,
      wikipedia_url: d.wikipedia_url,
      text: d.text,
      audio: d.audio_url ? [{ url: d.audio_url, title: d.audio_title, credit: d.audio_credit, license: d.audio_license, pageUrl: d.audio_page }] : [],
    });
  }
  for (const s of loadSpecies()) {
    const existing = meta.get(s.key);
    if (existing) {
      existing.audio = s.audio?.length ? s.audio : existing.audio;
      existing.summary = s.summary;
    } else {
      meta.set(s.key, s);
    }
  }
  speciesCache = meta;
  return meta;
}

function geminiEndpoint(): { base: string; headers: Record<string, string> } | null {
  const gateway = (process.env.GEMINI_EMBED_GATEWAY_URL || process.env.GEMINI_GATEWAY_URL)?.replace(/\/$/, '');
  if (gateway) return { base: gateway, headers: {} };
  const key = process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (key) return { base: 'https://generativelanguage.googleapis.com/v1beta', headers: { 'x-goog-api-key': key } };
  return null;
}

export function geminiConfigured(): boolean {
  return !!geminiEndpoint();
}

export async function embedParts(parts: Array<Record<string, unknown>>): Promise<number[]> {
  const cfg = geminiEndpoint();
  if (!cfg) throw new Error('Gemini embeddings are not configured');
  const response = await fetch(`${cfg.base}/models/gemini-embedding-2:embedContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cfg.headers },
    body: JSON.stringify({ content: { parts }, output_dimensionality: EMBED_DIM }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Gemini embedding ${response.status}: ${body.slice(0, 300)}`);
  const data = JSON.parse(body) as any;
  const values = data.embedding?.values || data.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length !== EMBED_DIM) throw new Error('Gemini embedding returned an unexpected shape');
  return values;
}

export class BirdGuide {
  constructor(private readonly memory: PineconeMemory) {}

  get birdsIndex(): string {
    return BIRDS_INDEX;
  }

  get fieldIndex(): string {
    return FIELD_INDEX;
  }

  async ingest(): Promise<{ species: number; field: number }> {
    const corpus = loadCorpus();
    if (!corpus.speciesDocs.length) throw new Error('Bird corpus is missing. Upload data/birds/corpus.json to the Sprite.');
    await this.memory.ensureIndexNamed(BIRDS_INDEX, BIRDS_SCHEMA);
    await this.memory.ensureIndexNamed(FIELD_INDEX, FIELD_SCHEMA);

    const docsA = corpus.speciesDocs.map((d) => ({
      _id: d._id,
      title: d.title,
      text: d.text,
      doc_type: 'species',
      species_key: d.species_key,
      common_name: d.common_name,
      scientific_name: d.scientific_name,
      image: d.image || '',
      wikipedia_url: d.wikipedia_url || '',
      audio_url: d.audio_url || '',
      audio_title: d.audio_title || '',
      audio_credit: d.audio_credit || '',
      audio_license: d.audio_license || '',
      audio_page: d.audio_page || '',
    }));
    const species = await this.memory.upsertDocuments(BIRDS_INDEX, BIRDS_NAMESPACE, docsA);

    let field = 0;
    for (let i = 0; i < corpus.fieldDocs.length; i += 24) {
      field += await this.memory.upsertDocuments(FIELD_INDEX, BIRDS_NAMESPACE, corpus.fieldDocs.slice(i, i + 24));
    }
    return { species, field };
  }

  private candidateFromFields(fields: Record<string, any>, species: Map<string, SpeciesMeta>): BirdCandidate | null {
    const key = String(fields.species_key || '');
    if (!key) return null;
    const meta = species.get(key);
    if (!meta) return null;
    const matchedAudio = fields.doc_type === 'audio' && fields.audio_url ? {
      url: String(fields.audio_url),
      title: fields.audio_title ? String(fields.audio_title) : undefined,
      credit: fields.audio_credit ? String(fields.audio_credit) : undefined,
      license: fields.audio_license ? String(fields.audio_license) : undefined,
      pageUrl: fields.audio_page ? String(fields.audio_page) : undefined,
    } : undefined;
    return {
      species_key: key,
      common_name: meta.name,
      scientific_name: meta.sci,
      image: meta.image,
      wikipedia_url: meta.wikipedia_url,
      text: meta.text || meta.summary || String(fields.text || ''),
      audio: meta.audio?.length ? meta.audio : (matchedAudio ? [matchedAudio] : []),
      ranks: {},
      score: 0,
      matchedAudio,
    };
  }

  async search(options: {
    text?: string;
    audioBase64?: string;
    audioMime?: string;
    imageBase64?: string;
    imageMime?: string;
    topK?: number;
  }): Promise<{
    query: { text: string; hasAudio: boolean; hasImage: boolean };
    candidates: BirdCandidate[];
    raw: { textHits: number; geminiTextHits: number; audioHits: number; imageHits: number; reranked: boolean };
  }> {
    const text = (options.text || '').trim();
    const hasAudio = !!options.audioBase64;
    const hasImage = !!options.imageBase64;
    if (!text && !hasAudio && !hasImage) throw new Error('Give the flock a description, an audio clip, or a photo.');
    if (!this.memory.configured) throw new Error('Pinecone is not connected.');
    if (!corpusCache) loadCorpus();
    const species = speciesMap();
    const candidates = new Map<string, BirdCandidate>();
    const get = (fields: Record<string, any>): BirdCandidate | null => {
      const key = String(fields.species_key || '');
      if (!key) return null;
      if (!candidates.has(key)) {
        const c = this.candidateFromFields(fields, species);
        if (!c) return null;
        candidates.set(key, c);
      }
      const c = candidates.get(key)!;
      if (fields.doc_type === 'audio' && fields.audio_url && !c.matchedAudio) {
        c.matchedAudio = {
          url: String(fields.audio_url),
          title: fields.audio_title ? String(fields.audio_title) : undefined,
          credit: fields.audio_credit ? String(fields.audio_credit) : undefined,
          license: fields.audio_license ? String(fields.audio_license) : undefined,
          pageUrl: fields.audio_page ? String(fields.audio_page) : undefined,
        };
      }
      return c;
    };
    const setRank = (c: BirdCandidate, key: keyof SourceRanks, rank: number) => {
      const current = c.ranks[key];
      if (typeof current !== 'number' || rank < current) (c.ranks as any)[key] = rank;
    };

    const raw = { textHits: 0, geminiTextHits: 0, audioHits: 0, imageHits: 0, reranked: false };

    // Signal 1 + 2: Pinecone hosted hybrid (BM25 full-text + llama-text-embed-v2) in the text index.
    if (text) {
      try {
        await this.memory.ensureIndexNamed(BIRDS_INDEX, BIRDS_SCHEMA);
        const result = await this.memory.searchRaw(BIRDS_INDEX, BIRDS_NAMESPACE, {
          top_k: 14,
          score_by: [
            { type: 'embed', fields: ['text'], query: text, alias: 'semantic' },
            { type: 'text', fields: ['text', 'title'], query: text, alias: 'lexical' },
          ],
          fusion: { type: 'rrf', rank_constant: 60, include_scores: true },
          include_fields: INCLUDE_FIELDS,
        });
        this.memory.reads++;
        const matches = result.matches || [];
        raw.textHits = matches.length;
        matches.forEach((match: any) => {
          const c = get(match);
          if (!c) return;
          const clauses = match._clauses || [];
          if (clauses[0]?.rank) setRank(c, 'semantic', clauses[0].rank);
          if (clauses[1]?.rank) setRank(c, 'lexical', clauses[1].rank);
        });
      } catch (error) {
        console.error('bird text search failed', error);
      }
    }

    // Signal 3: Gemini Embedding 2 text vector in the multimodal field index.
    if (text && geminiConfigured()) {
      try {
        await this.memory.ensureIndexNamed(FIELD_INDEX, FIELD_SCHEMA);
        const textVec = await embedParts([{ text: `task: search result | query: ${text}` }]);
        const result = await this.memory.searchRaw(FIELD_INDEX, BIRDS_NAMESPACE, {
          top_k: 18,
          score_by: [{ type: 'dense_vector', fields: ['embedding'], values: textVec, alias: 'gemini' }],
          include_fields: INCLUDE_FIELDS,
        });
        this.memory.reads++;
        const matches = result.matches || [];
        raw.geminiTextHits = matches.length;
        matches.forEach((match: any, index: number) => {
          const c = get(match);
          if (c) setRank(c, 'gemini', index + 1);
        });
      } catch (error) {
        console.error('bird gemini text search failed', error);
      }
    }

    // Signal 4: Gemini Embedding 2 audio vector (audio-to-audio / cross-modal) in the field index.
    if (options.audioBase64 && geminiConfigured()) {
      try {
        await this.memory.ensureIndexNamed(FIELD_INDEX, FIELD_SCHEMA);
        const audioVec = await embedParts([{
          inline_data: { mime_type: options.audioMime || 'audio/mpeg', data: options.audioBase64 },
        }]);
        const result = await this.memory.searchRaw(FIELD_INDEX, BIRDS_NAMESPACE, {
          top_k: 14,
          score_by: [{ type: 'dense_vector', fields: ['embedding'], values: audioVec, alias: 'audio' }],
          include_fields: INCLUDE_FIELDS,
        });
        this.memory.reads++;
        const matches = result.matches || [];
        raw.audioHits = matches.length;
        matches.forEach((match: any, index: number) => {
          const c = get(match);
          if (!c) return;
          // Audio clips count more than a cross-modal species-text hit.
          const rank = match.doc_type === 'audio' ? index + 1 : index + 4;
          setRank(c, 'audio', rank);
        });
      } catch (error) {
        console.error('bird audio search failed', error);
      }
    }

    // Signal 5: Gemini Embedding 2 image vector (photo of the bird) in the same field index.
    if (options.imageBase64 && geminiConfigured()) {
      try {
        await this.memory.ensureIndexNamed(FIELD_INDEX, FIELD_SCHEMA);
        const imageVec = await embedParts([{
          inline_data: { mime_type: options.imageMime || 'image/jpeg', data: options.imageBase64 },
        }]);
        const result = await this.memory.searchRaw(FIELD_INDEX, BIRDS_NAMESPACE, {
          top_k: 16,
          score_by: [{ type: 'dense_vector', fields: ['embedding'], values: imageVec, alias: 'image' }],
          include_fields: INCLUDE_FIELDS,
        });
        this.memory.reads++;
        const matches = result.matches || [];
        raw.imageHits = matches.length;
        matches.forEach((match: any, index: number) => {
          const c = get(match);
          if (!c) return;
          const rank = match.doc_type === 'image' ? index + 1 : index + 4;
          setRank(c, 'image', rank);
        });
      } catch (error) {
        console.error('bird image search failed', error);
      }
    }

    const weights: Array<[keyof SourceRanks, number]> = [
      ['semantic', 1.0], ['lexical', 0.8], ['gemini', 1.0], ['audio', 0.35], ['image', 0.6],
    ];
    for (const c of candidates.values()) {
      let score = 0;
      for (const [key, weight] of weights) {
        const rank = c.ranks[key];
        if (typeof rank === 'number' && rank > 0) score += weight / (60 + rank);
      }
      c.score = score;
    }

    let list = [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 10);

    // Rerank candidate species with Pinecone's hosted bge-reranker-v2-m3.
    if (list.length && text) {
      try {
        const ranked = await this.memory.rerankDocs(
          text,
          list.map((c) => ({ id: c.species_key, text: `${c.common_name} (${c.scientific_name}): ${c.text}` })),
          list.length,
        );
        const byId = new Map(ranked.map((r) => [r.id, r.score]));
        for (const c of list) {
          const score = byId.get(c.species_key);
          if (typeof score === 'number') c.rerankScore = score;
        }
        if (ranked.length) {
          const order = new Map(ranked.map((r, i) => [r.id, i + 1]));
          const maxConsensus = Math.max(...list.map((c) => c.score)) || 1;
          const maxRerank = Math.max(...list.map((c) => c.rerankScore ?? 0)) || 1;
          const combined = (c: BirdCandidate) => 0.5 * ((c.rerankScore ?? 0) / maxRerank) + 0.5 * (c.score / maxConsensus);
          list.sort((a, b) => combined(b) - combined(a));
          // a species that leads every Pinecone retrieval signal outranks a lone rerank swap
          const consensusLeader = list.find((c) =>
            c.ranks.semantic === 1 && c.ranks.lexical === 1 && c.ranks.gemini === 1 && (order.get(c.species_key) ?? 99) <= 3
          );
          if (consensusLeader) {
            list = [consensusLeader, ...list.filter((c) => c.species_key !== consensusLeader.species_key)];
          }
          list.forEach((c) => { c.ranks.rerank = order.get(c.species_key) ?? null; });
          raw.reranked = true;
        }
      } catch (error) {
        console.error('bird rerank failed', error);
      }
    }

    return {
      query: { text, hasAudio, hasImage },
      candidates: list.slice(0, options.topK || 6),
      raw,
    };
  }
}
