import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Answer, BoxArchive, Run } from '../shared/types.js';

const BOX_GATEWAY = process.env.BOX_GATEWAY_URL?.replace(/\/$/, '');
const FOLDER_NAME = 'Murmuration Yard Journal';

export interface BoxJournalEntry {
  id: string;
  name: string;
  kind: 'note' | 'photo' | 'audio' | 'other';
  createdAt: string;
  size: number;
  url: string;
}

export interface BoxJournalNote {
  id: string;
  name: string;
  createdAt: string;
  url: string;
  text: string;
}

export function boxConfigured(): boolean {
  return !!BOX_GATEWAY;
}

let folderCache: { id: string; name: string } | null = null;
let notesCache: { at: number; notes: BoxJournalNote[] } | null = null;

async function boxJson(pathname: string, init: RequestInit = {}): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${BOX_GATEWAY}${pathname}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
        signal: AbortSignal.timeout(30_000),
      });
      const text = await response.text();
      if (!response.ok) {
        const error = new Error(`Box ${response.status}: ${text.slice(0, 300)}`);
        if (response.status === 429 || response.status >= 500) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
          continue;
        }
        throw error;
      }
      return text ? JSON.parse(text) : {};
    } catch (error) {
      lastError = error;
      if (attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Box request failed');
}

async function ensureFolder(): Promise<{ id: string; name: string }> {
  if (folderCache) return folderCache;
  const listed = await boxJson('/2.0/folders/0/items?limit=1000');
  const existing = (listed.entries || []).find((entry: any) => entry.type === 'folder' && entry.name === FOLDER_NAME);
  if (existing) {
    folderCache = { id: String(existing.id), name: existing.name };
    return folderCache;
  }
  const created = await boxJson('/2.0/folders', {
    method: 'POST',
    body: JSON.stringify({ name: FOLDER_NAME, parent: { id: '0' } }),
  });
  folderCache = { id: String(created.id), name: created.name || FOLDER_NAME };
  return folderCache;
}

async function uploadFile(folderId: string, name: string, bytes: Buffer, mime: string): Promise<{ id: string; name: string; url: string }> {
  const form = new FormData();
  form.append('attributes', JSON.stringify({ name, parent: { id: folderId } }));
  form.append('file', new Blob([new Uint8Array(bytes)], { type: mime }), name);
  const response = await fetch(`${BOX_GATEWAY}/upload/files/content`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Box upload ${response.status}: ${text.slice(0, 300)}`);
  const data = JSON.parse(text);
  const entry = data.entries?.[0] || data;
  return { id: String(entry.id), name: entry.name || name, url: `https://app.box.com/file/${entry.id}` };
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function verifyUpload(fileId: string, bytes: Buffer): Promise<{ sha256: string; verified: boolean }> {
  const expected = sha256(bytes);
  try {
    const response = await fetch(`${BOX_GATEWAY}/2.0/files/${fileId}/content`, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return { sha256: expected, verified: false };
    const downloaded = Buffer.from(await response.arrayBuffer());
    return { sha256: expected, verified: sha256(downloaded) === expected };
  } catch {
    return { sha256: expected, verified: false };
  }
}

function localPublicFile(publicPath: string | undefined): string | null {
  if (!publicPath || !publicPath.startsWith('/')) return null;
  const rel = publicPath.replace(/^\//, '');
  const candidates = [
    path.join(process.cwd(), 'dist', 'client', rel),
    path.join(process.cwd(), 'src', 'client', 'public', rel),
  ];
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

export function fieldNoteMarkdown(run: Run, answer: Answer): string {
  const id = answer.identification;
  const lines: string[] = [];
  lines.push(`# Murmuration Field Note${id ? ` — ${id.commonName}` : ''}`);
  lines.push('');
  lines.push(`- **Date:** ${new Date(run.createdAt).toISOString()}`);
  lines.push(`- **Flight:** ${run.id}`);
  if (run.observer) lines.push(`- **Observer:** ${run.observer.name} (${run.observer.email})`);
  if (id) {
    lines.push(`- **Identification:** ${id.commonName} (*${id.scientificName}*)`);
    lines.push(`- **Confidence:** ${Math.round(answer.confidence * 100)}%`);
    if (id.wikipediaUrl) lines.push(`- **Wikipedia:** ${id.wikipediaUrl}`);
  }
  lines.push('');
  lines.push('## Field observation');
  lines.push('');
  lines.push(`> ${run.question}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(answer.summary);
  lines.push('');
  if (answer.points.length) {
    lines.push('## Evidence & reasoning');
    lines.push('');
    answer.points.forEach((point, index) => lines.push(`${index + 1}. ${point.text}`));
    lines.push('');
  }
  if (id?.alternatives?.length) {
    lines.push('## Also considered');
    lines.push('');
    for (const alt of id.alternatives) lines.push(`- **${alt.commonName}**${alt.scientificName ? ` (*${alt.scientificName}*)` : ''} — ${alt.reason}`);
    lines.push('');
  }
  if (answer.disagreements.length) {
    lines.push('## Preserved disagreement');
    lines.push('');
    for (const item of answer.disagreements) lines.push(`- ${item.text}`);
    lines.push('');
  }
  if (answer.memoryNote) {
    lines.push('## Pinecone yard memory');
    lines.push('');
    lines.push(answer.memoryNote);
    lines.push('');
  }
  lines.push('## Candidate species & Pinecone retrieval signals');
  lines.push('');
  for (const source of run.sources) {
    const r = source.ranks || {};
    const ranks = [
      r.rerank ? `rerank #${r.rerank}` : '',
      r.semantic ? `hosted-semantic #${r.semantic}` : '',
      r.lexical ? `BM25 #${r.lexical}` : '',
      r.gemini ? `gemini-text #${r.gemini}` : '',
      r.audio ? `audio-vector #${r.audio}` : '',
    ].filter(Boolean).join(', ');
    lines.push(`- **${source.title}**${ranks ? ` — ${ranks}` : ''}${source.url ? ` — ${source.url}` : ''}`);
  }
  lines.push('');
  if (answer.citations.length) {
    lines.push('## Sources');
    lines.push('');
    for (const citation of answer.citations) {
      lines.push(`- ${citation.title}${citation.url ? ` — ${citation.url}` : ''}`);
    }
    lines.push('');
  }
  if (id?.audio?.length) {
    lines.push('## Recordings');
    lines.push('');
    for (const audio of id.audio) {
      lines.push(`- ${audio.title || audio.url}${audio.credit ? ` — ${audio.credit}` : ''}${audio.license ? ` (${audio.license})` : ''}${audio.pageUrl ? ` — ${audio.pageUrl}` : ''}`);
    }
    lines.push('');
  }
  lines.push('## Flight log');
  lines.push('');
  for (const trace of run.traces) {
    lines.push(`### ${trace.agent} / ${trace.kind} — ${trace.title} (${Math.round(trace.confidence * 100)}%)`);
    lines.push('');
    lines.push(trace.text);
    lines.push('');
  }
  lines.push('---');
  lines.push('Built on Fly.io Sprites · Pinecone field guide + shared memory · Deepgram voice · Box archive');
  lines.push('');
  return lines.join('\n');
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'field-note';
}

export function fileKind(name: string): BoxJournalEntry['kind'] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.md')) return 'note';
  if (/\.(jpe?g|png|webp)$/.test(lower)) return 'photo';
  if (/\.(mp3|wav|m4a|ogg)$/.test(lower)) return 'audio';
  return 'other';
}

export async function listJournal(limit = 24): Promise<{ folderId: string; folderName: string; folderUrl: string; entries: BoxJournalEntry[] }> {
  if (!BOX_GATEWAY) throw new Error('Box connector is not configured');
  const folder = await ensureFolder();
  const data = await boxJson(`/2.0/folders/${folder.id}/items?limit=100&fields=id,type,name,created_at,modified_at,size`);
  const entries: BoxJournalEntry[] = (data.entries || [])
    .filter((entry: any) => entry.type === 'file')
    .map((entry: any) => ({
      id: String(entry.id),
      name: String(entry.name),
      kind: fileKind(String(entry.name)),
      createdAt: String(entry.created_at || entry.modified_at || ''),
      size: Number(entry.size || 0),
      url: `https://app.box.com/file/${entry.id}`,
    }))
    .sort((a: BoxJournalEntry, b: BoxJournalEntry) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
  return {
    folderId: folder.id,
    folderName: folder.name,
    folderUrl: `https://app.box.com/folder/${folder.id}`,
    entries,
  };
}

export async function recentJournalNotes(limit = 3): Promise<BoxJournalNote[]> {
  if (!BOX_GATEWAY) return [];
  if (notesCache && Date.now() - notesCache.at < 60_000) return notesCache.notes.slice(0, limit);
  try {
    let { entries } = await listJournal(60);
    if (!entries.length) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      entries = (await listJournal(60)).entries;
    }
    const notes: BoxJournalNote[] = [];
    for (const entry of entries.filter((item) => item.kind === 'note').slice(0, limit)) {
      try {
        const response = await fetch(`${BOX_GATEWAY}/2.0/files/${entry.id}/content`, { signal: AbortSignal.timeout(20_000) });
        if (!response.ok) continue;
        const text = (await response.text()).replace(/\r/g, '').trim().slice(0, 2200);
        if (text) notes.push({ id: entry.id, name: entry.name, createdAt: entry.createdAt, url: entry.url, text });
      } catch {
        // A missing or unreadable note should not block a flight.
      }
    }
    notesCache = { at: Date.now(), notes };
    return notes.slice(0, limit);
  } catch {
    return [];
  }
}

export async function archiveFieldNote(run: Run, answer: Answer): Promise<BoxArchive | null> {
  if (!BOX_GATEWAY) return null;
  try {
    const folder = await ensureFolder();
    const id = answer.identification;
    const stamp = new Date(run.createdAt).toISOString().slice(0, 16).replace('T', ' ').replace(':', '');
    const baseName = id ? `${slug(id.commonName)}-${stamp}` : `flight-${run.id}`;
    const files: BoxArchive['files'] = [];

    const noteBytes = Buffer.from(fieldNoteMarkdown(run, answer), 'utf8');
    const noteName = `Field Note - ${id ? id.commonName : 'Flock'} - ${stamp}.md`;
    const note = await uploadFile(folder.id, noteName, noteBytes, 'text/markdown');
    const noteCheck = await verifyUpload(note.id, noteBytes);
    const noteText = noteBytes.toString('utf8');
    const citationTitlesPresent = answer.citations.every((citation) => noteText.includes(citation.title));
    const speciesPresent = !id || noteText.toLowerCase().includes(id.commonName.toLowerCase());
    const noteVerified = noteCheck.verified && citationTitlesPresent && speciesPresent;
    files.push({ ...note, type: 'note', sha256: noteCheck.sha256, verified: noteVerified });

    const imagePath = localPublicFile(id?.image);
    if (imagePath) {
      const ext = path.extname(imagePath) || '.jpg';
      const photoBytes = readFileSync(imagePath);
      const photo = await uploadFile(folder.id, `${baseName}-photo${ext}`, photoBytes, ext === '.png' ? 'image/png' : 'image/jpeg');
      const photoCheck = await verifyUpload(photo.id, photoBytes);
      files.push({ ...photo, type: 'photo', sha256: photoCheck.sha256, verified: photoCheck.verified });
    }

    const audioPath = localPublicFile(id?.audio?.[0]?.url || run.audioUrl);
    if (audioPath) {
      const ext = path.extname(audioPath) || '.mp3';
      const audioBytes = readFileSync(audioPath);
      const audio = await uploadFile(folder.id, `${baseName}-recording${ext}`, audioBytes, ext === '.wav' ? 'audio/wav' : 'audio/mpeg');
      const audioCheck = await verifyUpload(audio.id, audioBytes);
      files.push({ ...audio, type: 'audio', sha256: audioCheck.sha256, verified: audioCheck.verified });
    }

    notesCache = null;
    return {
      folderId: folder.id,
      folderName: folder.name,
      folderUrl: `https://app.box.com/folder/${folder.id}`,
      verified: files.length > 0 && files.every((file) => file.verified === true),
      noteSha256: noteCheck.sha256,
      files,
    };
  } catch (error) {
    console.error('Box archive failed:', error);
    return null;
  }
}
