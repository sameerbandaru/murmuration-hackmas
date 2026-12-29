#!/usr/bin/env node
/**
 * Add Gemini Embedding 2 image vectors for each species reference photo to the
 * bird corpus (doc_type: "image" in the multimodal field index).
 *
 * Usage: node scripts/add_bird_images.mjs [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS_FILE = path.join(ROOT, 'data', 'birds', 'corpus.json');
const IMG_DIR = path.join(ROOT, 'src', 'client', 'public', 'birds', 'img');
const DIM = 768;
const FORCE = process.argv.includes('--force');

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.GOOGLE_AI_API_KEY;
if (!KEY) throw new Error('GOOGLE_AI_API_KEY is required');

const corpus = JSON.parse(fs.readFileSync(CORPUS_FILE, 'utf8'));
const speciesDocs = corpus.fieldDocs.filter((d) => d.doc_type === 'species');
const existing = new Set(corpus.fieldDocs.filter((d) => d.doc_type === 'image').map((d) => d._id));

const todo = [];
for (const doc of speciesDocs) {
  const id = `image_${doc.species_key}`;
  if (!FORCE && existing.has(id)) continue;
  const imgPath = path.join(IMG_DIR, `${doc.species_key}.jpg`);
  if (!fs.existsSync(imgPath)) { console.log('missing image for', doc.species_key); continue; }
  todo.push({ doc, id, imgPath });
}
console.log(`Embedding ${todo.length} species images (dim ${DIM})...`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function embedBatch(items) {
  const out = [];
  const batchSize = 16;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const body = {
      requests: batch.map((item) => ({
        model: 'models/gemini-embedding-2',
        content: { parts: [{ inline_data: { mime_type: 'image/jpeg', data: fs.readFileSync(item.imgPath).toString('base64') } }] },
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
      console.log(`  retry ${attempt + 1} (${r.status})`);
      await sleep(15000 * (attempt + 1));
    }
    console.log(`  embedded ${Math.min(i + batchSize, items.length)}/${items.length}`);
    await sleep(12000);
  }
  return out;
}

if (todo.length) {
  const vectors = await embedBatch(todo);
  const keep = corpus.fieldDocs.filter((d) => d.doc_type !== 'image' || !todo.some((t) => t.id === d._id));
  todo.forEach((item, i) => {
    const d = item.doc;
    keep.push({
      _id: item.id,
      title: `Photo — ${d.common_name}`,
      text: `Reference photo of ${d.common_name} (${d.scientific_name}).`,
      doc_type: 'image',
      species_key: d.species_key,
      common_name: d.common_name,
      scientific_name: d.scientific_name,
      image: d.image,
      wikipedia_url: d.wikipedia_url,
      embedding: vectors[i],
    });
  });
  corpus.fieldDocs = keep;
  corpus.imageModel = 'gemini-embedding-2';
  fs.writeFileSync(CORPUS_FILE, JSON.stringify(corpus));
  console.log(`Updated corpus: ${corpus.fieldDocs.length} field docs (${todo.length} images added)`);
} else {
  console.log('All images already embedded.');
}
