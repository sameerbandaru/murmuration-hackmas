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

export interface PineconeOptions {
  indexName?: string;
  namespace?: string;
}

const DEFAULT_SCHEMA = {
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
};

/**
 * Pinecone Documents API client that works in both modes:
 * - direct: api.pinecone.io + the index host returned by describe
 * - connector: the Sprite gateway, which resolves /indexes/:name to the index host
 *
 * The connector path is intentional: the Sprite never sees the Pinecone key.
 */
export class PineconeMemory {
  private readonly mode = pineconeMode();
  private readonly gateway = process.env.PINECONE_GATEWAY_URL?.replace(/\/$/, '');
  private readonly apiKey = process.env.PINECONE_API_KEY;
  private readonly indexName: string;
  private readonly namespace: string;
  private readonly hosts = new Map<string, string>();
  private readonly ready = new Map<string, Promise<void>>();
  reads = 0;
  writes = 0;

  constructor(options: PineconeOptions = {}) {
    this.indexName = options.indexName || INDEX_NAME;
    this.namespace = options.namespace || NAMESPACE;
  }

  get configured(): boolean {
    return this.mode !== 'none';
  }

  get index(): string {
    return this.indexName;
  }

  get namespaceName(): string {
    return this.namespace;
  }

  private controlUrl(path: string): string {
    const base = this.mode === 'connector' ? this.gateway! : 'https://api.pinecone.io';
    return `${base}${path}`;
  }

  private dataUrl(indexName: string, path: string): string {
    if (this.mode === 'connector') {
      return `${this.gateway}/indexes/${encodeURIComponent(indexName)}${path}`;
    }
    const host = this.hosts.get(indexName);
    if (!host) throw new PineconeError(`Index ${indexName} host is not known yet`);
    return `${host}${path}`;
  }

  private async request<T>(url: string, init: RequestInit = {}, timeoutMs = 45_000): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    headers.set('X-Pinecone-Api-Version', API_VERSION);
    if (this.mode === 'api-key') headers.set('Api-Key', this.apiKey!);
    if (this.mode === 'connector') headers.delete('Authorization');

    const response = await fetch(url, {
      ...init,
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new PineconeError(`Pinecone ${response.status}: ${body.slice(0, 500)}`, response.status);
    }
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  }

  async describeIndex(indexName = this.indexName): Promise<any> {
    return this.request<any>(this.controlUrl(`/indexes/${encodeURIComponent(indexName)}`));
  }

  private isReady(described: any): boolean {
    const state = described.status?.state || described.status?.ready;
    return state === 'Ready' || state === 'ready' || state === true || described.status?.ready === true;
  }

  async ensureIndexNamed(indexName: string, schema: Record<string, unknown> = DEFAULT_SCHEMA): Promise<void> {
    if (!this.configured) throw new PineconeError('Pinecone is not configured');
    const existing = this.ready.get(indexName);
    if (existing) return existing;
    const promise = (async () => {
      const listed = await this.request<any>(this.controlUrl('/indexes'));
      const indexes = Array.isArray(listed) ? listed : listed.indexes || [];
      const found = indexes.some((item: any) => (typeof item === 'string' ? item : item.name) === indexName);
      if (!found) {
        try {
          await this.request<any>(this.controlUrl('/indexes'), {
            method: 'POST',
            body: JSON.stringify({ name: indexName, schema }),
          });
        } catch (error) {
          if (!(error instanceof PineconeError && error.status === 409)) throw error;
        }
      }

      for (let attempt = 0; attempt < 60; attempt++) {
        const described = await this.describeIndex(indexName);
        const host = described.host || described.status?.host;
        if (host) {
          this.hosts.set(indexName, host.startsWith('http') ? host : `https://${host}`);
        }
        if (this.isReady(described) && (this.mode === 'connector' || this.hosts.get(indexName))) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      throw new PineconeError(`Pinecone index ${indexName} did not become ready in time`);
    })();
    this.ready.set(indexName, promise);
    try {
      await promise;
    } catch (error) {
      this.ready.delete(indexName);
      throw error;
    }
  }

  async ensureIndex(): Promise<void> {
    return this.ensureIndexNamed(this.indexName, DEFAULT_SCHEMA);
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

  async upsertDocuments(indexName: string, namespace: string, documents: Array<Record<string, unknown>>): Promise<number> {
    let count = 0;
    for (let i = 0; i < documents.length; i += 96) {
      const batch = documents.slice(i, i + 96);
      const url = this.dataUrl(indexName, `/namespaces/${encodeURIComponent(namespace)}/documents/upsert`);
      let lastError: unknown;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          await this.request(url, { method: 'POST', body: JSON.stringify({ documents: batch }) });
          lastError = undefined;
          break;
        } catch (error) {
          lastError = error;
          const status = error instanceof PineconeError ? error.status : undefined;
          if (!(status === 502 || status === 503 || status === 429 || status === 500)) break;
          await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
        }
      }
      if (lastError) throw lastError;
      count += batch.length;
    }
    return count;
  }

  async upsertTraces(traces: Trace[], question: string): Promise<void> {
    if (!traces.length) return;
    await this.ensureIndex();
    await this.upsertDocuments(this.indexName, this.namespace, traces.map((trace) => this.traceToDocument(trace, question)));
    this.writes += traces.length;
  }

  async waitForDocuments(ids: string[], timeoutMs = 15_000): Promise<void> {
    if (!ids.length) return;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const url = this.dataUrl(this.indexName, `/namespaces/${encodeURIComponent(this.namespace)}/documents/fetch`);
        const result = await this.request<any>(url, {
          method: 'POST',
          body: JSON.stringify({ ids, include_fields: ['title'] }),
        }, 10_000);
        const documents = result.documents || result.data || {};
        const found = Array.isArray(documents) ? documents.length : Object.keys(documents).length;
        if (found >= ids.length) return;
      } catch {
        // Indexing is asynchronous; a transient miss is expected.
      }
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
  }

  async searchRaw(indexName: string, namespace: string, body: Record<string, unknown>): Promise<any> {
    const url = this.dataUrl(indexName, `/namespaces/${encodeURIComponent(namespace)}/documents/search`);
    // retrieval should fall back to in-memory traces quickly if the gateway stalls
    return this.request<any>(url, { method: 'POST', body: JSON.stringify(body) }, 12_000);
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

    const result = await this.searchRaw(this.indexName, this.namespace, {
      score_by: [
        { type: 'embed', fields: ['text'], query: options.query, alias: 'semantic' },
        { type: 'text', fields: ['text', 'title'], query: options.query, alias: 'lexical' },
      ],
      fusion: { type: 'rrf', rank_constant: 60, include_scores: true },
      top_k: options.topK || 10,
      include_fields: ['*'],
      ...(filter ? { filter } : {}),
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

  async rerankDocs(query: string, docs: Array<{ id: string; text: string }>, topN = 8): Promise<Array<{ id: string; score: number }>> {
    if (!docs.length) return [];
    const url = this.controlUrl('/rerank');
    const result = await this.request<any>(url, {
      method: 'POST',
      body: JSON.stringify({
        model: 'bge-reranker-v2-m3',
        query,
        documents: docs.map((doc) => ({ id: doc.id, text: doc.text })),
        top_n: Math.min(topN, docs.length),
        return_documents: false,
        rank_fields: ['text'],
      }),
    }, 12_000);
    return (result.data || []).map((item: any) => ({
      id: item.document?.id || docs[item.index]?.id,
      score: item.score,
    })).filter((item: any) => item.id);
  }

  async rerank(query: string, traces: Trace[], topN = 8): Promise<Array<{ id: string; score: number }>> {
    return this.rerankDocs(query, traces.map((trace) => ({ id: trace.id, text: `${trace.title}\n${trace.text}` })), topN);
  }

  async deleteRun(runId: string): Promise<void> {
    await this.ensureIndex();
    const url = this.dataUrl(this.indexName, `/namespaces/${encodeURIComponent(this.namespace)}/documents/delete`);
    await this.request(url, {
      method: 'POST',
      body: JSON.stringify({ filter: { run_id: { $eq: runId } } }),
    });
  }
}
