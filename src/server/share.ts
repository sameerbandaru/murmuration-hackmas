import type { Run } from '../shared/types.js';

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shareUrl(runId: string, baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, '')}/f/${encodeURIComponent(runId)}`;
}

export interface ShareMeta {
  title: string;
  description: string;
  image: string;
  url: string;
  species: string | null;
}

export function shareMeta(run: Run, baseUrl: string): ShareMeta {
  const base = baseUrl.replace(/\/$/, '');
  const id = run.answer?.identification;
  if (!id) {
    return {
      title: 'Murmuration · Release a flock',
      description: 'A backyard-birding flock with a Pinecone memory. Describe a bird, add a recording or photo, and get a cited field note.',
      image: `${base}/birds/img/northern_cardinal.jpg`,
      url: shareUrl(run.id, base),
      species: null,
    };
  }
  const confidence = Math.round((run.answer?.confidence ?? id.confidence) * 100);
  const summary = (run.answer?.summary || '').replace(/\s+/g, ' ').trim();
  return {
    title: `${id.commonName} · Murmuration field note`,
    description: `${confidence}% confidence. ${summary}`.slice(0, 220),
    image: id.image ? `${base}${id.image}` : `${base}/birds/img/northern_cardinal.jpg`,
    url: shareUrl(run.id, base),
    species: id.commonName,
  };
}

export function injectShareMeta(html: string, run: Run, baseUrl: string): string {
  const meta = shareMeta(run, baseUrl);
  const tags = [
    '<meta property="og:type" content="article" />',
    '<meta property="og:site_name" content="Murmuration" />',
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(meta.image)}" />`,
  ].join('\n    ');
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${escapeHtml(meta.description)}" />`)
    .replace('</head>', `    ${tags}\n  </head>`);
}
