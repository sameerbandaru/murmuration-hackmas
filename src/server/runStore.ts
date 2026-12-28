import { EventEmitter } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { nanoid } from 'nanoid';
import type { Run, RunEvent, Source } from '../shared/types.js';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const RUNS_FILE = path.join(DATA_DIR, 'runs.json');
const runs = new Map<string, Run>();
const bus = new EventEmitter();
let saveTimer: NodeJS.Timeout | undefined;
let loaded = false;

export async function loadRuns(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    await mkdir(DATA_DIR, { recursive: true });
    const saved = JSON.parse(await readFile(RUNS_FILE, 'utf8')) as Run[];
    for (const run of saved) {
      if (!['done', 'error'].includes(run.status)) {
        run.status = 'error';
        run.error = 'The Sprite restarted before this flight finished.';
      }
      runs.set(run.id, run);
    }
  } catch {
    // First boot: no run history yet.
  }
}

async function persist(): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  const recent = [...runs.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
  await writeFile(RUNS_FILE, JSON.stringify(recent, null, 2));
}

export function schedulePersist(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persist().catch(console.error), 250);
}

export function createRun(question: string, sources: Source[]): Run {
  const now = new Date().toISOString();
  const run: Run = {
    id: `run_${nanoid(10)}`,
    question,
    status: 'queued',
    createdAt: now,
    updatedAt: now,
    sources,
    traces: [],
    stats: { pineconeReads: 0, pineconeWrites: 0, recalledMemories: 0, agents: 3 },
  };
  runs.set(run.id, run);
  schedulePersist();
  return run;
}

export function getRun(id: string): Run | undefined {
  return runs.get(id);
}

export function listRuns(): Run[] {
  return [...runs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function touch(run: Run): void {
  run.updatedAt = new Date().toISOString();
  schedulePersist();
}

export function publish(runId: string, type: RunEvent['type'], payload: unknown): void {
  const event: RunEvent = { type, runId, payload, at: new Date().toISOString() };
  bus.emit(runId, event);
}

export function subscribe(runId: string, listener: (event: RunEvent) => void): () => void {
  bus.on(runId, listener);
  return () => bus.off(runId, listener);
}

export function removeRun(id: string): boolean {
  const removed = runs.delete(id);
  if (removed) schedulePersist();
  return removed;
}