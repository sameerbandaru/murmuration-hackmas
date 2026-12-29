export type AgentId = 'scout' | 'skeptic' | 'weaver';
export type TraceKind = 'evidence' | 'inference' | 'challenge' | 'memory' | 'synthesis';
export type RunStatus =
  | 'queued'
  | 'gathering'
  | 'recalling'
  | 'flocking'
  | 'cross-examining'
  | 'synthesizing'
  | 'archiving'
  | 'done'
  | 'error';

export interface SourceAudio {
  url: string;
  title?: string;
  credit?: string;
  license?: string;
  pageUrl?: string;
}

export interface SourceRanks {
  lexical?: number | null;
  semantic?: number | null;
  gemini?: number | null;
  audio?: number | null;
  image?: number | null;
  rerank?: number | null;
  rrf?: number;
}

export interface Source {
  id: string;
  title: string;
  url?: string;
  text: string;
  kind: 'web' | 'note' | 'demo' | 'bird';
  image?: string;
  scientificName?: string;
  audio?: SourceAudio[];
  ranks?: SourceRanks;
}

export interface Trace {
  id: string;
  runId: string;
  agent: AgentId | 'system';
  kind: TraceKind;
  title: string;
  text: string;
  confidence: number;
  sourceIds: string[];
  parentIds: string[];
  tags: string[];
  createdAt: string;
  score?: number;
  semanticRank?: number | null;
  lexicalRank?: number | null;
}

export interface Citation {
  id: string;
  title: string;
  url?: string;
  quote?: string;
  image?: string;
  scientificName?: string;
  audio?: SourceAudio[];
}

export interface AnswerPoint {
  text: string;
  citationIds: string[];
}

export interface Disagreement {
  text: string;
  traceIds: string[];
}

export interface Identification {
  commonName: string;
  scientificName: string;
  image?: string;
  wikipediaUrl?: string;
  audio?: SourceAudio[];
  confidence: number;
  alternatives: Array<{
    commonName: string;
    scientificName?: string;
    reason: string;
    image?: string;
  }>;
}

export interface Answer {
  summary: string;
  points: AnswerPoint[];
  disagreements: Disagreement[];
  confidence: number;
  citations: Citation[];
  memoryNote?: string;
  identification?: Identification;
  watchlistHit?: string | null;
}

export interface RunStats {
  pineconeReads: number;
  pineconeWrites: number;
  recalledMemories: number;
  agents: number;
  birdCandidates?: number;
  reranked?: number;
}

export interface BoxArchive {
  folderId: string;
  folderName: string;
  folderUrl: string;
  verified: boolean;
  noteSha256?: string;
  files: Array<{ id: string; name: string; url: string; type: 'note' | 'photo' | 'audio'; sha256?: string; verified?: boolean }>;
}

export interface Run {
  id: string;
  question: string;
  status: RunStatus;
  createdAt: string;
  updatedAt: string;
  sources: Source[];
  traces: Trace[];
  answer?: Answer;
  answerAt?: string;
  doneAt?: string;
  stats: RunStats;
  error?: string;
  audioUrl?: string;
  imageUrl?: string;
  box?: BoxArchive;
  observer?: { id: string; email: string; name: string };
  watchlist?: string[];
}

export interface MemoryHit {
  id: string;
  score: number | null;
  semanticRank: number | null;
  lexicalRank: number | null;
  fields: Record<string, unknown>;
}

export interface BirdCandidate {
  species_key: string;
  common_name: string;
  scientific_name: string;
  image?: string;
  wikipedia_url?: string;
  text: string;
  audio?: SourceAudio[];
  ranks: SourceRanks;
  score: number;
  rerankScore?: number;
  matchedAudio?: SourceAudio;
}

export interface RunEvent {
  type: 'status' | 'trace' | 'answer' | 'error' | 'stats';
  runId: string;
  payload: unknown;
  at: string;
}

export const AGENTS: Record<AgentId, { name: string; role: string; color: string }> = {
  scout: {
    name: 'Scout',
    role: 'Reads the field marks and audio signal, and argues for the strongest match.',
    color: '#d7ff64',
  },
  skeptic: {
    name: 'Skeptic',
    role: 'Hunts for confusion species, weak field marks, and counterevidence.',
    color: '#ff8a66',
  },
  weaver: {
    name: 'Weaver',
    role: 'Connects habitat, range, season, and your past sightings in Pinecone.',
    color: '#80cfff',
  },
};
