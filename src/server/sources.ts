import * as cheerio from 'cheerio';
import { nanoid } from 'nanoid';
import type { Source } from '../shared/types.js';

const MAX_SOURCE_CHARS = 7_000;

export async function fetchSource(input: { title?: string; url?: string; text?: string }): Promise<Source> {
  if (input.text?.trim()) {
    return {
      id: `src_${nanoid(8)}`,
      title: input.title?.trim() || 'Untitled note',
      url: input.url,
      text: input.text.trim().slice(0, MAX_SOURCE_CHARS),
      kind: 'note',
    };
  }
  if (!input.url) throw new Error('A source needs a URL or text');

  const response = await fetch(input.url, {
    headers: { 'User-Agent': 'Murmuration/1.0 (+https://fly.io/hackmas)' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Could not fetch ${input.url} (${response.status})`);
  const html = await response.text();
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, nav, footer, header, form, aside').remove();
  const title = input.title?.trim() || $('meta[property="og:title"]').attr('content') || $('title').first().text().trim() || input.url;
  const root = $('article').length ? $('article') : $('main').length ? $('main') : $('body');
  const text = root.text().replace(/\s+/g, ' ').trim().slice(0, MAX_SOURCE_CHARS);
  if (text.length < 100) throw new Error(`Not enough readable text at ${input.url}`);
  return { id: `src_${nanoid(8)}`, title, url: input.url, text, kind: 'web' };
}