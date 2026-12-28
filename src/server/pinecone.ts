import type { MemoryHit, Trace } from '../shared/types.js';

const API_VERSION = '2026-10';
const INDEX_NAME = process.env.PINECONE_INDEX || 'murmuration';
const NAMESPACE = process.env.PINECONE_NAMESPACE || 'personal';

export type PineconeMode = 'connector' | 'api-key' | 'none';

export function pineconeMode(): PineconeMode {
  if (process.env.PINECONE_GATEWAY_URL) return 'connector';
  if (process.env.PINECONE_API_KEY) return 'api-key';
  return 'none';
}

export class PineconeError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

interface PineconeResponse<T> {
  data: T;
  usage?: unknown;
}

/**
 * A small Documents API client that works in both modes:
 * - direct: api.pinecone.io + the index host returned by describe
 * - connector: the Sprite gateway, which resolves /indexes/:name to the index host
 *
 * The connector path is intentional: the Sprite never sees the Pinecone key.
 */
export class PineconeMemory {
  private readonly mode = pineconeMode();
  private readonly gateway = process.env.PINECONE_GATEWAY_URL?.replace(/\/$/, '');
  private readonly apiKey = process.env.PINECONE_API_KEY;
  private indexHost?: string;
  private ready?: Promise<void>;
  reads = 0;
  writes = 0;

  get configured(): boolean {
    return this.mode !== 'none';
  }

  get indexName(): string {
    return INDEX_NAME;
  }

  get namespace(): string {
    return NAMESPACE;
  }

  private controlUrl(path: string): string {
    const base = this.mode === 'connector' ? this.gateway! : 'https://api.pinecone.io';
    return `${base}${path}`;
  }

  private async dataUrl(path: string): Promise<string> {
    if (this.mode === 'connector') {
      return `${this.gateway}/indexes/${encodeURIComponent(INDEX_NAME)}${path}`;
    }
    await this.ensureIndex();
    return `${this.indexHost}${path}`;
  }

  private async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    headers.set('X-Pinecone-Api-Version', API_VERSION);
    if (this.mode === 'api-key') headers.set('Api-Key', this.apiKey!);
    if (this.mode === 'connector') headers.delete('Authorization');

    const response = await fetch(url, {
      ...init,
      headers,
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new PineconeError(`Pinecone ${response.status}: ${body.slice(0, 500)}`, response.status);
    }
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  }

  async ensureIndex(): Promise<void> {
    if (!this.configured) throw new PineconeError('Pinecone is not configured');
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const listed = await this.request<any>(this.controlUrl('/indexes'));
      const indexes = Array.isArray(listed) ? listed : listed.indexes || [];
      let index = indexes.find((item: any) =>
        (typeof item === 'string' ? item : item.name) === INDEX_NAME
      );

      if (!index) {
        try {
          await this.request<any>(this.controlUrl('/indexes'), {
            method: 'POST',
            body: JSON.stringify({
              name: INDEX_NAME,
              schema: {
                fields: {
                  text: {
                    type: 'string',
                    full_text_search: { language: 'en', stemming: true },
                    embed: { model: 'llama-text-embed-v2' },
                  },
                  title: {
                    type: 'string',
                    full_text_search: { language: 'en', stemming: true },
                  },
                },
              },
            }),
          });
        } catch (error) {
          if (!(error instanceof PineconeError && error.status === 409)) throw error;
        }
      }

      for (let attempt = 0; attempt < 45; attempt++) {
        const described = await this.request<any>(
          this.controlUrl(`/indexes/${encodeURIComponent(INDEX_NAME)}`)
        );
        const state = described.status?.state || described.status?.ready;
        const host = described.host || described.status?.host;
        this.indexHost = host ? (host.startsWith('http') ? host : `https://${host}`) : undefined;
        if ((state === 'Ready' || state === 'ready' || state === true || described.status?.ready === true) && this.indexHost) {
          return;
        }
        if (this.mode === 'connector' && (state === 'Ready' || state === 'ready' || described.status?.ready === true)) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      throw new PineconeError('Pinecone index did not become ready in time');
    })();
    return this.ready;
  }

  private traceToDocument(trace: Trace, question: string): Record<string, unknown> {
    return {
      _id: trace.id,
      text: `${trace.title}\n${trace.text}`,
      title: trace.title,
      body: trace.text,
      run_id: trace.runId,
      agent: trace.agent,
      kind: trace.kind,
      confidence: trace.confidence,
      source_ids: trace.sourceIds,
      parent_ids: trace.parentIds,
      tags: trace.tags,
      created_at: trace.createdAt,
      question,
    };
  }

  async upsertTraces(traces: Trace[], question: string): Promise<void> {
    if (!traces.length) return;
    await this.ensureIndex();
    const url = await this.dataUrl(`/namespaces/${encodeURIComponent(NAMESPACE)}/documents/upsert`);
    await this.request(url, {
      method: 'POST',
      body: JSON.stringify({ documents: traces.map((trace) => this.traceToDocument(trace, question)) }),
    });
    this.writes += traces.length;
  }

  async waitForDocuments(ids: string[], timeoutMs = 15_000): Promise<void> {
    if (!ids.length) return;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const url = await this.dataUrl(`/namespaces/${encodeURIComponent(NAMESPACE)}/documents/fetch`);
        const result = await this.request<any>(url, {
          method: 'POST',
          body: JSON.stringify({ ids, include_fields: ['title'] }),
        });
        const documents = result.documents || result.data || {};
        const found = Array.isArray(documents) ? documents.length : Object.keys(documents).length;
        if (found >= ids.length) return;
      } catch {
        // Indexing is asynchronous; a transient miss is expected.
      }
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
  }

  async search(options: {
    query: string;
    topK?: number;
    runId?: string;
    excludeRunId?: string;
  }): Promise<MemoryHit[]> {
    await this.ensureIndex();
    const filter = options.runId
      ? { run_id: { $eq: options.runId } }
      : options.excludeRunId
        ? { run_id: { $ne: options.excludeRunId } }
        : undefined;

    const url = await this.dataUrl(`/namespaces/${encodeURIComponent(NAMESPACE)}/documents/search`);
    const result = await this.request<any>(url, {
      method: 'POST',
      body: JSON.stringify({
        score_by: [
          { type: 'embed', fields: ['text'], query: options.query, alias: 'semantic' },
          { type: 'text', fields: ['text', 'title'], query: options.query, alias: 'lexical' },
        ],
        fusion: { type: 'rrf', rank_constant: 60, include_scores: true },
        top_k: options.topK || 10,
        include_fields: ['*'],
        ...(filter ? { filter } : {}),
      }),
    });
    this.reads++;

    return (result.matches || []).map((match: any) => {
      const clauses = match._clauses || [];
      return {
        id: match._id,
        score: match._score ?? null,
        semanticRank: clauses[0]?.rank ?? null,
        lexicalRank: clauses[1]?.rank ?? null,
        fields: Object.fromEntries(
          Object.entries(match).filter(([key]) => !['_id', '_score', '_clauses'].includes(key))
        ),
      } satisfies MemoryHit;
    });
  }

  async rerank(query: string, traces: Trace[], topN = 8): Promise<Array<{ id: string; score: number }>> {
    if (!traces.length) return [];
    const url = this.controlUrl('/rerank');
    const result = await this.request<any>(url, {
      method: 'POST',
      body: JSON.stringify({
        model: 'bge-reranker-v2-m3',
        query,
        documents: traces.map((trace) => ({ id: trace.id, text: `${trace.title}\n${trace.text}` })),
        top_n: Math.min(topN, traces.length),
        return_documents: false,
        rank_fields: ['text'],
      }),
    });
    return (result.data || []).map((item: any) => ({
      id: item.document?.id || traces[item.index]?.id,
      score: item.score,
    })).filter((item: any) => item.id);
  }

  async deleteRun(runId: string): Promise<void> {
    await this.ensureIndex();
    const url = await this.dataUrl(`/namespaces/${encodeURIComponent(NAMESPACE)}/documents/delete`);
    await this.request(url, {
      method: 'POST',
      body: JSON.stringify({ filter: { run_id: { $eq: runId } } }),
    });
  }
}