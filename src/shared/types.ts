export type AgentId = 'scout' | 'skeptic' | 'weaver';
export type TraceKind = 'evidence' | 'inference' | 'challenge' | 'memory' | 'synthesis';
export type RunStatus =
  | 'queued'
  | 'gathering'
  | 'recalling'
  | 'flocking'
  | 'cross-examining'
  | 'synthesizing'
  | 'done'
  | 'error';

export interface Source {
  id: string;
  title: string;
  url?: string;
  text: string;
  kind: 'web' | 'note' | 'demo';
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
}

export interface AnswerPoint {
  text: string;
  citationIds: string[];
}

export interface Disagreement {
  text: string;
  traceIds: string[];
}

export interface Answer {
  summary: string;
  points: AnswerPoint[];
  disagreements: Disagreement[];
  confidence: number;
  citations: Citation[];
  memoryNote?: string;
}

export interface RunStats {
  pineconeReads: number;
  pineconeWrites: number;
  recalledMemories: number;
  agents: number;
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
  stats: RunStats;
  error?: string;
}

export interface MemoryHit {
  id: string;
  score: number | null;
  semanticRank: number | null;
  lexicalRank: number | null;
  fields: Record<string, unknown>;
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
    role: 'Finds the strongest evidence and useful prior memories.',
    color: '#d7ff64',
  },
  skeptic: {
    name: 'Skeptic',
    role: 'Hunts for counterevidence, ambiguity, and unsupported leaps.',
    color: '#ff8a66',
  },
  weaver: {
    name: 'Weaver',
    role: 'Connects findings across sources and earlier flights.',
    color: '#80cfff',
  },
};