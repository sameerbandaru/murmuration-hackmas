import { describe, expect, it } from 'vitest';
import type { Run } from '../shared/types.js';
import { escapeHtml, injectShareMeta, shareMeta, shareUrl } from './share.js';

function runWithAnswer(overrides: Partial<Run> = {}): Run {
  return {
    id: 'run_abc123',
    question: 'Bright red bird with a crest.',
    status: 'done',
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
    sources: [],
    traces: [],
    stats: { pineconeReads: 0, pineconeWrites: 0, recalledMemories: 0, agents: 3 },
    answer: {
      summary: 'A bright red crested bird with a black mask is an adult male Northern cardinal.',
      points: [],
      disagreements: [],
      confidence: 0.93,
      citations: [],
      identification: {
        commonName: 'Northern cardinal',
        scientificName: 'Cardinalis cardinalis',
        image: '/birds/img/northern_cardinal.jpg',
        confidence: 0.93,
        alternatives: [],
      },
    },
    ...overrides,
  };
}

describe('shareable field notes', () => {
  it('builds a species title, confidence summary, image, and permalink', () => {
    const meta = shareMeta(runWithAnswer(), 'https://murmuration.test/');
    expect(meta.title).toBe('Northern cardinal · Murmuration field note');
    expect(meta.description).toContain('93% confidence.');
    expect(meta.image).toBe('https://murmuration.test/birds/img/northern_cardinal.jpg');
    expect(meta.url).toBe('https://murmuration.test/f/run_abc123');
    expect(meta.species).toBe('Northern cardinal');
  });

  it('falls back to the landing copy when the flight has no identification yet', () => {
    const pending = runWithAnswer({ status: 'flocking', answer: undefined });
    const meta = shareMeta(pending, 'https://murmuration.test');
    expect(meta.title).toBe('Murmuration · Release a flock');
    expect(meta.species).toBeNull();
    expect(meta.url).toBe('https://murmuration.test/f/run_abc123');
  });

  it('injects Open Graph and Twitter tags into the app shell', () => {
    const html = '<html><head><title>Old</title><meta name="description" content="Old copy" /></head><body></body></html>';
    const out = injectShareMeta(html, runWithAnswer(), 'https://murmuration.test');
    expect(out).toContain('<title>Northern cardinal · Murmuration field note</title>');
    expect(out).toContain('property="og:title" content="Northern cardinal · Murmuration field note"');
    expect(out).toContain('property="og:image" content="https://murmuration.test/birds/img/northern_cardinal.jpg"');
    expect(out).toContain('name="twitter:card" content="summary_large_image"');
    expect(out).toContain('content="93% confidence.');
  });

  it('escapes quotes and markup in shared metadata', () => {
    expect(escapeHtml('A "crested" <bird> & friends')).toBe('A &quot;crested&quot; &lt;bird&gt; &amp; friends');
    const tricky = runWithAnswer();
    tricky.answer!.summary = 'He said "look" <script>alert(1)</script>';
    const out = injectShareMeta('<html><head><title>Old</title><meta name="description" content="Old" /></head></html>', tricky, 'https://murmuration.test');
    expect(out).not.toContain('<script>alert(1)</script>');
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('encodes run ids in permalinks', () => {
    expect(shareUrl('run a/b', 'https://murmuration.test/')).toBe('https://murmuration.test/f/run%20a%2Fb');
  });
});
