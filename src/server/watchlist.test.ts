import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WatchlistStore, watchlistHit, watchlistScopeKey } from './watchlist.js';

const tempFiles: string[] = [];

function tempFile(): string {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'murmuration-watchlist-')), 'watchlists.json');
  tempFiles.push(file);
  return file;
}

afterEach(() => {
  for (const file of tempFiles.splice(0)) {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

describe('yard watchlist', () => {
  it('adds and removes target species per scope without duplicates', () => {
    const store = new WatchlistStore(tempFile());
    expect(store.keys('shared')).toEqual([]);
    expect(store.set('shared', 'northern_cardinal', true)).toEqual(['northern_cardinal']);
    expect(store.set('shared', 'northern_cardinal', true)).toEqual(['northern_cardinal']);
    expect(store.set('shared', 'blue_jay', true)).toEqual(['northern_cardinal', 'blue_jay']);
    expect(store.set('shared', 'northern_cardinal', false)).toEqual(['blue_jay']);
  });

  it('keeps signed-in and shared watchlists separate', () => {
    const store = new WatchlistStore(tempFile());
    store.set('shared', 'blue_jay', true);
    store.set('user:user_1', 'baltimore_oriole', true);
    expect(store.keys('shared')).toEqual(['blue_jay']);
    expect(store.keys('user:user_1')).toEqual(['baltimore_oriole']);
    expect(store.keys('user:user_2')).toEqual([]);
  });

  it('persists watchlists across store instances', () => {
    const file = tempFile();
    new WatchlistStore(file).set('user:user_1', 'american_goldfinch', true);
    expect(new WatchlistStore(file).keys('user:user_1')).toEqual(['american_goldfinch']);
  });

  it('uses a personal scope for signed-in observers and a shared scope otherwise', () => {
    expect(watchlistScopeKey({ id: 'user_123' })).toBe('user:user_123');
    expect(watchlistScopeKey(null)).toBe('shared');
    expect(watchlistScopeKey(undefined)).toBe('shared');
  });

  it('flags a matching species regardless of case and ignores misses', () => {
    expect(watchlistHit('Northern cardinal', ['northern cardinal'])).toBe('Northern cardinal');
    expect(watchlistHit('Blue jay', ['Northern cardinal', 'blue jay'])).toBe('Blue jay');
    expect(watchlistHit('Blue jay', ['Northern cardinal'])).toBeNull();
    expect(watchlistHit('Blue jay', [])).toBeNull();
    expect(watchlistHit(undefined, ['Blue jay'])).toBeNull();
  });
});
