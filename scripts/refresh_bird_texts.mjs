#!/usr/bin/env node
/**
 * Refresh species field-guide text in the corpus by selecting Wikipedia
 * paragraphs about field marks, voice, and habitat instead of taxonomy.
 *
 * Usage: node scripts/refresh_bird_texts.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS_FILE = path.join(ROOT, 'data', 'birds', 'corpus.json');
const SPECIES_FILE = path.join(ROOT, 'data', 'birds', 'species.json');
const DIM = 768;
const UA = { 'User-Agent': 'MurmurationHackmas/1.0 (bird corpus builder; sameerbandaru007@gmail.com)' };

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.GOOGLE_AI_API_KEY;
if (!KEY) throw new Error('GOOGLE_AI_API_KEY is required');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s = '') => s
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\[\d+\]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

async function getJson(url, retries = 5) {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (attempt === retries - 1) throw e;
      await sleep(1200 * (attempt + 1));
    }
  }
}

async function wikipediaExtract(title) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(title)}`;
  const j = await getJson(url);
  const page = Object.values(j.query?.pages || {})[0];
  return page?.extract || '';
}

const SECTION_HEADINGS = /^(description|identification|plumage|appearance|voice|vocalization|song|call|behavior|behaviour|habitat|distribution|diet|feeding|reproduction|breeding|taxonomy|systematics|subspecies|references|external links|further reading|see also|notes|citations)$/i;

function buildFieldGuideText(raw, common, sci) {
  const paras = raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 50 && !SECTION_HEADINGS.test(line))
    .map(clean)
    .filter((line) => line.length > 50);

  const good = /(plumage|feather|colou?r|crest|bill|beak|tail|wing|throat|breast|underparts|upperparts|supercilium|eye-?ring|eye-?stripe|eye-?line|mask|cap|identif|field mark|distinguish|similar species|length|wingspan|weight|song|call|vocal|sing|whistle|trill|chirp|warble|hoot|cry|scream|habitat|woodland|forest|garden|suburb|yard|feeder|grassland|marsh|diet|seed|insect|fruit|migrat|breed)/i;
  const bad = /(genus|family|subspecies|phylogen|taxonom|clad|fossil|etymolog|named after|described by|listed as least concern|IUCN|state bird|coat-of-arms|interbreed|subfamily|tribe|species complex|binomial|authority|holotype|synonym)/i;

  const scored = paras.map((p, idx) => {
    const matches = p.match(new RegExp(good.source, 'gi')) || [];
    let score = matches.length;
    if (/song|call|vocal|sing|whistle|hoot|scream|cry|coo|jay/i.test(p)) score += 5;
    if (/plumage|crest|bill|beak|tail|wing|throat|breast|mask|cap|supercilium|eye-?ring|eye-?stripe/i.test(p)) score += 4;
    if (/identif|distinguish|similar|field mark/i.test(p)) score += 4;
    if (/habitat|woodland|forest|garden|suburb|yard|feeder|grassland|marsh/i.test(p)) score += 2;
    if (bad.test(p)) score -= 7;
    if (idx < 2) score -= 2;
    if (p.length < 120) score -= 2;
    return { p, score, idx };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 7);

  const ordered = scored.sort((a, b) => a.idx - b.idx).map((item) => item.p).join(' ');
  return `${common} (${sci}) field guide. ${ordered}`.slice(0, 2200);
}

async function embedTexts(items) {
  const out = [];
  const batchSize = 16;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const body = {
      requests: batch.map((item) => ({
        model: 'models/gemini-embedding-2',
        content: { parts: [{ text: `title: ${item.common_name} | text: ${item.text}` }] },
        output_dimensionality: DIM,
      })),
    };
    for (let attempt = 0; attempt < 6; attempt++) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:batchEmbedContents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify(body),
      });
      const t = await r.text();
      if (r.ok) {
        const j = JSON.parse(t);
        const vecs = (j.embeddings || []).map((e) => e.values);
        if (vecs.length !== batch.length) throw new Error(`expected ${batch.length} embeddings, got ${vecs.length}`);
        out.push(...vecs);
        break;
      }
      if (attempt === 5) throw new Error(`embed ${r.status}: ${t.slice(0, 300)}`);
      console.log(`  embed retry ${attempt + 1} (${r.status})`);
      await sleep(15000 * (attempt + 1));
    }
    console.log(`  embedded ${Math.min(i + batchSize, items.length)}/${items.length}`);
    await sleep(12000);
  }
  return out;
}

async function main() {
  const corpus = JSON.parse(fs.readFileSync(CORPUS_FILE, 'utf8'));
  const speciesDocs = corpus.fieldDocs.filter((d) => d.doc_type === 'species');
  console.log(`Refreshing field-guide text for ${speciesDocs.length} species...`);
  const updated = [];
  for (let i = 0; i < speciesDocs.length; i++) {
    const doc = speciesDocs[i];
    try {
      const raw = await wikipediaExtract(doc.common_name);
      if (!raw) { console.log(`  [${i + 1}] no extract for ${doc.common_name}`); continue; }
      const text = buildFieldGuideText(raw, doc.common_name, doc.scientific_name);
      updated.push({ doc, text });
      if ((i + 1) % 10 === 0) console.log(`  fetched ${i + 1}/${speciesDocs.length}`);
    } catch (e) {
      console.log(`  [${i + 1}] failed ${doc.common_name}: ${e.message}`);
    }
    await sleep(120);
  }
  console.log(`Embedding ${updated.length} refreshed species texts...`);
  const vectors = await embedTexts(updated);

  const textByKey = new Map(updated.map((item, i) => [item.doc.species_key, { text: item.text, embedding: vectors[i] }]));
  for (const doc of corpus.speciesDocs) {
    const next = textByKey.get(doc.species_key);
    if (next) doc.text = next.text;
  }
  for (const doc of corpus.fieldDocs) {
    const next = textByKey.get(doc.species_key);
    if (next) {
      doc.text = next.text;
      if (doc.doc_type === 'species') doc.embedding = next.embedding;
    }
  }
  corpus.textRefreshedAt = new Date().toISOString();
  fs.writeFileSync(CORPUS_FILE, JSON.stringify(corpus));

  if (fs.existsSync(SPECIES_FILE)) {
    const species = JSON.parse(fs.readFileSync(SPECIES_FILE, 'utf8'));
    for (const sp of species) {
      const next = textByKey.get(sp.key);
      if (next) sp.summary = next.text.slice(0, 300);
    }
    fs.writeFileSync(SPECIES_FILE, JSON.stringify(species, null, 2));
  }

  for (const key of ['baltimore_oriole', 'red_tailed_hawk', 'chipping_sparrow', 'northern_cardinal']) {
    const doc = corpus.speciesDocs.find((d) => d.species_key === key);
    if (doc) console.log(`\n[${key}] ${doc.text.slice(0, 500)}`);
  }
  console.log(`\nUpdated corpus.json (${(fs.statSync(CORPUS_FILE).size / 1024 / 1024).toFixed(2)} MB)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
