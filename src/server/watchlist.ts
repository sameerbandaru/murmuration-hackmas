import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DEFAULT_FILE = path.join(DATA_DIR, 'watchlists.json');

export class WatchlistStore {
  private cache: Record<string, string[]> | null = null;

  constructor(private readonly file = DEFAULT_FILE) {}

  private load(): Record<string, string[]> {
    if (this.cache) return this.cache;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.cache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      this.cache = {};
    }
    return this.cache!;
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.load(), null, 2));
    } catch {
      // watchlist persistence should never break a flight or API request
    }
  }

  keys(scopeKey: string): string[] {
    const list = this.load()[scopeKey];
    return Array.isArray(list) ? [...new Set(list.map(String))] : [];
  }

  set(scopeKey: string, speciesKey: string, watched: boolean): string[] {
    const data = this.load();
    const current = new Set(Array.isArray(data[scopeKey]) ? data[scopeKey] : []);
    if (watched) current.add(speciesKey);
    else current.delete(speciesKey);
    data[scopeKey] = [...current];
    this.cache = data;
    this.save();
    return data[scopeKey];
  }
}

export function watchlistScopeKey(user?: { id: string } | null): string {
  return user ? `user:${user.id}` : 'shared';
}

export function watchlistHit(commonName: string | undefined | null, targets: string[] | undefined | null): string | null {
  if (!commonName || !targets?.length) return null;
  const wanted = new Set(targets.map((target) => target.trim().toLowerCase()));
  return wanted.has(commonName.trim().toLowerCase()) ? commonName : null;
}

export const defaultWatchlistStore = new WatchlistStore();
