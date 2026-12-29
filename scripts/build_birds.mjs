#!/usr/bin/env node
/**
 * Build the North American backyard-bird corpus for Murmuration.
 *
 * For each species:
 *   - Wikipedia plain-text extract + thumbnail
 *   - 1-2 short field recordings from Wikimedia Commons (trimmed to 20s mp3)
 *   - Gemini Embedding 2 (multimodal) vectors for the species text and audio clips
 *
 * Outputs:
 *   data/birds/corpus.json                       (documents + 768-d embeddings)
 *   data/birds/species.json                      (lightweight species index)
 *   src/client/public/birds/img/<key>.jpg
 *   src/client/public/birds/audio/<key>_<i>.mp3
 *
 * Requires GOOGLE_AI_API_KEY (or in .env) and ffmpeg on PATH.
 * Usage: node scripts/build_birds.mjs [--limit N] [--skip-audio]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'src', 'client', 'public', 'birds');
const DATA_DIR = path.join(ROOT, 'data', 'birds');
const IMG_DIR = path.join(PUBLIC_DIR, 'img');
const AUDIO_DIR = path.join(PUBLIC_DIR, 'audio');
const RAW_DIR = path.join(DATA_DIR, 'raw_audio');
for (const dir of [PUBLIC_DIR, DATA_DIR, IMG_DIR, AUDIO_DIR, RAW_DIR]) fs.mkdirSync(dir, { recursive: true });

const UA = { 'User-Agent': 'MurmurationHackmas/1.0 (bird corpus builder; sameerbandaru007@gmail.com)' };
const DIM = 768;
const limitArg = process.argv.indexOf('--limit');
const LIMIT = limitArg >= 0 ? Number(process.argv[limitArg + 1]) : Infinity;
const SKIP_AUDIO = process.argv.includes('--skip-audio');

// Load .env if present
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.GOOGLE_AI_API_KEY;

const SPECIES = [
  ['northern_cardinal', 'Northern cardinal', 'Cardinalis cardinalis'],
  ['blue_jay', 'Blue jay', 'Cyanocitta cristata'],
  ['american_robin', 'American robin', 'Turdus migratorius'],
  ['black_capped_chickadee', 'Black-capped chickadee', 'Poecile atricapillus'],
  ['tufted_titmouse', 'Tufted titmouse', 'Baeolophus bicolor'],
  ['white_breasted_nuthatch', 'White-breasted nuthatch', 'Sitta carolinensis'],
  ['downy_woodpecker', 'Downy woodpecker', 'Dryobates pubescens'],
  ['red_bellied_woodpecker', 'Red-bellied woodpecker', 'Melanerpes carolinus'],
  ['hairy_woodpecker', 'Hairy woodpecker', 'Leuconotopicus villosus'],
  ['northern_flicker', 'Northern flicker', 'Colaptes auratus'],
  ['pileated_woodpecker', 'Pileated woodpecker', 'Dryocopus pileatus'],
  ['american_goldfinch', 'American goldfinch', 'Spinus tristis'],
  ['house_finch', 'House finch', 'Haemorhous mexicanus'],
  ['purple_finch', 'Purple finch', 'Haemorhous purpureus'],
  ['mourning_dove', 'Mourning dove', 'Zenaida macroura'],
  ['house_sparrow', 'House sparrow', 'Passer domesticus'],
  ['song_sparrow', 'Song sparrow', 'Melospiza melodia'],
  ['white_throated_sparrow', 'White-throated sparrow', 'Zonotrichia albicollis'],
  ['chipping_sparrow', 'Chipping sparrow', 'Spizella passerina'],
  ['dark_eyed_junco', 'Dark-eyed junco', 'Junco hyemalis'],
  ['eastern_towhee', 'Eastern towhee', 'Pipilo erythrophthalmus'],
  ['carolina_wren', 'Carolina wren', 'Thryothorus ludovicianus'],
  ['house_wren', 'House wren', 'Troglodytes aedon'],
  ['ruby_throated_hummingbird', 'Ruby-throated hummingbird', 'Archilochus colubris'],
  ['cedar_waxwing', 'Cedar waxwing', 'Bombycilla cedrorum'],
  ['eastern_bluebird', 'Eastern bluebird', 'Sialia sialis'],
  ['american_crow', 'American crow', 'Corvus brachyrhynchos'],
  ['common_grackle', 'Common grackle', 'Quiscalus quiscula'],
  ['red_winged_blackbird', 'Red-winged blackbird', 'Agelaius phoeniceus'],
  ['baltimore_oriole', 'Baltimore oriole', 'Icterus galbula'],
  ['northern_mockingbird', 'Northern mockingbird', 'Mimus polyglottos'],
  ['european_starling', 'European starling', 'Sturnus vulgaris'],
  ['red_tailed_hawk', 'Red-tailed hawk', 'Buteo jamaicensis'],
  ['coopers_hawk', "Cooper's hawk", 'Accipiter cooperii'],
  ['great_blue_heron', 'Great blue heron', 'Ardea herodias'],
  ['mallard', 'Mallard', 'Anas platyrhynchos'],
  ['canada_goose', 'Canada goose', 'Branta canadensis'],
  ['killdeer', 'Killdeer', 'Charadrius vociferus'],
  ['belted_kingfisher', 'Belted kingfisher', 'Megaceryle alcyon'],
  ['scarlet_tanager', 'Scarlet tanager', 'Piranga olivacea'],
  ['rose_breasted_grosbeak', 'Rose-breasted grosbeak', 'Pheucticus ludovicianus'],
  ['indigo_bunting', 'Indigo bunting', 'Passerina cyanea'],
  ['yellow_warbler', 'Yellow warbler', 'Setophaga petechia'],
  ['american_redstart', 'American redstart', 'Setophaga ruticilla'],
  ['barn_swallow', 'Barn swallow', 'Hirundo rustica'],
  ['eastern_phoebe', 'Eastern phoebe', 'Sayornis phoebe'],
  ['wood_duck', 'Wood duck', 'Aix sponsa'],
  ['barred_owl', 'Barred owl', 'Strix varia'],
  ['great_horned_owl', 'Great horned owl', 'Bubo virginianus'],
  ['wild_turkey', 'Wild turkey', 'Meleagris gallopavo'],
].slice(0, LIMIT);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s = '') => s
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\[\d+\]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

async function getJson(url, { retries = 5, label = '' } = {}) {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j.error && /busy|too many|rate/i.test(JSON.stringify(j.error))) throw new Error(j.error.code || 'busy');
      return j;
    } catch (e) {
      if (attempt === retries - 1) throw e;
      await sleep(1200 * (attempt + 1) + Math.random() * 600);
    }
  }
}

async function wikipedia(title) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts%7Cpageimages&explaintext=1&exsectionformat=plain&piprop=thumbnail&pithumbsize=800&titles=${encodeURIComponent(title)}`;
  const j = await getJson(url, { label: 'wikipedia' });
  const page = Object.values(j.query?.pages || {})[0];
  if (!page || page.missing) return null;
  const raw = page.extract || '';
  const paras = raw.split(/\n+/).map(clean).filter((p) => p.length > 40);
  let text = paras.slice(0, 2).join(' ');
  const kw = /song|call|vocal|plumage|feather|crest|bill|identif|length|wingspan|weight|habitat|found|breed|marking|colou?r/i;
  for (const p of paras.slice(2)) {
    if (text.length > 2300) break;
    if (kw.test(p)) text += ` ${p}`;
  }
  text = text.slice(0, 2600);
  const imageUrl = page.thumbnail?.source;
  return { title: page.title, text, imageUrl, pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent((page.title || title).replace(/ /g, '_'))}` };
}

async function commonsAudio(scientific, common) {
  const titles = [];
  // 1) category members
  for (const cat of [`Category:${scientific} (audio files)`, `Category:Audio files of ${scientific}`]) {
    try {
      const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=categorymembers&cmtitle=${encodeURIComponent(cat)}&cmtype=file&cmlimit=60`;
      const j = await getJson(u, { retries: 3 });
      for (const m of j.query?.categorymembers || []) titles.push(m.title);
    } catch {}
    if (titles.length) break;
  }
  // 2) fallback search
  if (!titles.length) {
    try {
      const s = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srsearch=${encodeURIComponent(`${scientific} filetype:audio`)}&srnamespace=6&srlimit=15`;
      const sr = await getJson(s, { retries: 5 });
      for (const x of sr.query?.search || []) titles.push(x.title);
    } catch {}
  }
  const unique = [...new Set(titles)];
  if (!unique.length) return [];
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cduration%7Cextmetadata&titles=${unique.slice(0, 30).map(encodeURIComponent).join('|')}`;
  const j = await getJson(u, { retries: 4 });
  const out = [];
  for (const p of Object.values(j.query?.pages || {})) {
    const ii = p.imageinfo?.[0] || {};
    if (!ii.url || !/audio|mpeg|wav|ogg|flac|flac/i.test(ii.mime || '')) continue;
    out.push({
      title: p.title,
      url: ii.url.split('?')[0],
      mime: ii.mime,
      size: ii.size || 0,
      duration: Number(ii.duration) || 0,
      pageUrl: ii.descriptionurl,
      artist: clean(ii.extmetadata?.Artist?.value || '').slice(0, 80),
      license: clean(ii.extmetadata?.LicenseShortName?.value || ''),
      desc: clean(ii.extmetadata?.ImageDescription?.value || '').slice(0, 200),
    });
  }
  // Prefer mp3, reasonable length, small-ish
  out.sort((a, b) => {
    const amp3 = /mpeg/.test(a.mime) ? 0 : 1;
    const bmp3 = /mpeg/.test(b.mime) ? 0 : 1;
    if (amp3 !== bmp3) return amp3 - bmp3;
    const ad = a.duration > 4 && a.duration < 120 ? a.duration : 999;
    const bd = b.duration > 4 && b.duration < 120 ? b.duration : 999;
    return ad - bd;
  });
  return out;
}

function ffmpegToMp3(rawPath, mp3Path, seconds = 20) {
  execFileSync('ffmpeg', ['-y', '-i', rawPath, '-t', String(seconds), '-ac', '1', '-ar', '44100', '-b:a', '64k', mp3Path], { stdio: 'ignore' });
}

async function downloadClip(speciesKey, file, idx) {
  const mp3Path = path.join(AUDIO_DIR, `${speciesKey}_${idx}.mp3`);
  if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 2000) return mp3Path;
  const cleanUrl = file.url;
  const ext = path.extname(new URL(cleanUrl).pathname) || '.ogg';
  const rawPath = path.join(RAW_DIR, `${speciesKey}_${idx}${ext}`);
  const r = await fetch(cleanUrl, { headers: UA, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`download ${r.status}`);
  fs.writeFileSync(rawPath, Buffer.from(await r.arrayBuffer()));
  ffmpegToMp3(rawPath, mp3Path, 20);
  return mp3Path;
}

async function downloadImage(speciesKey, imageUrl) {
  const out = path.join(IMG_DIR, `${speciesKey}.jpg`);
  if (fs.existsSync(out) && fs.statSync(out).size > 1000) return `/birds/img/${speciesKey}.jpg`;
  if (!imageUrl) return null;
  try {
    const r = await fetch(imageUrl, { headers: UA, signal: AbortSignal.timeout(30000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1000) return null;
    fs.writeFileSync(out, buf);
    return `/birds/img/${speciesKey}.jpg`;
  } catch { return null; }
}

async function embedBatch(items) {
  // items: array of parts arrays
  const out = [];
  const batchSize = 20;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const body = {
      requests: batch.map((parts) => ({
        model: 'models/gemini-embedding-2',
        content: { parts },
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
        if (vecs.length !== batch.length || vecs.some((v) => !v || v.length !== DIM)) {
          throw new Error(`bad embeddings response: ${vecs.length}/${batch.length}`);
        }
        out.push(...vecs);
        break;
      }
      if (attempt === 5) throw new Error(`embed ${r.status}: ${t.slice(0, 300)}`);
      console.log(`  embed retry ${attempt + 1} (${r.status}) — batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(items.length / batchSize)}`);
      await sleep(15000 * (attempt + 1));
    }
    await sleep(12000); // stay under the free-tier embedding requests/minute limit
  }
  return out;
}

async function main() {
  if (!KEY) throw new Error('GOOGLE_AI_API_KEY is required');
  console.log(`Building corpus for ${SPECIES.length} species (dim ${DIM})`);
  const speciesMeta = [];
  const jobs = []; // per species: { meta, embedItems, audioMeta }

  let done = 0;
  for (const [key, name, sci] of SPECIES) {
    done++;
    console.log(`\n[${done}/${SPECIES.length}] ${name} (${sci})`);
    let wiki = null;
    try { wiki = await wikipedia(name); } catch (e) { console.log('  wiki err', e.message); }
    if (!wiki) { console.log('  no wikipedia page, skipping'); continue; }
    const image = await downloadImage(key, wiki.imageUrl);
    console.log(`  wiki: ${wiki.text.length} chars, image=${image || 'none'}`);

    const audioMetas = [];
    if (!SKIP_AUDIO) {
      let files = [];
      try { files = await commonsAudio(sci, name); } catch (e) { console.log('  commons err', e.message); }
      const picks = files.slice(0, 2);
      console.log(`  audio candidates: ${files.length}, picking ${picks.length}`);
      for (let i = 0; i < picks.length; i++) {
        try {
          const mp3 = await downloadClip(key, picks[i], i);
          audioMetas.push({
            index: i,
            file: `/birds/audio/${key}_${i}.mp3`,
            localPath: mp3,
            title: picks[i].title,
            pageUrl: picks[i].pageUrl,
            artist: picks[i].artist,
            license: picks[i].license,
          });
        } catch (e) { console.log(`  clip ${i} failed: ${e.message}`); }
      }
    }

    speciesMeta.push({ key, name, sci, wiki, image, audioMetas });
    if (done % 8 === 0) await sleep(500);
  }

  console.log(`\nEmbedding ${speciesMeta.length} species text + audio clips in batches...`);
  const embedItems = [];
  const plan = [];
  for (const sp of speciesMeta) {
    plan.push({ sp, kind: 'species_text', parts: [{ text: `title: ${sp.name} | text: ${sp.wiki.text}` }] });
    embedItems.push(plan[plan.length - 1].parts);
    for (const a of sp.audioMetas) {
      const b64 = fs.readFileSync(a.localPath).toString('base64');
      plan.push({ sp, kind: 'audio', audio: a, parts: [{ inline_data: { mime_type: 'audio/mpeg', data: b64 } }] });
      embedItems.push(plan[plan.length - 1].parts);
    }
  }
  const vectors = await embedBatch(embedItems);

  const speciesDocs = [];
  const fieldDocs = [];
  const speciesIndex = [];
  for (let i = 0; i < plan.length; i++) {
    const { sp, kind, audio } = plan[i];
    const vec = vectors[i];
    if (kind === 'species_text') {
      const primaryAudio = sp.audioMetas[0];
      const meta = {
        doc_type: 'species',
        species_key: sp.key,
        common_name: sp.name,
        scientific_name: sp.sci,
        image: sp.image || '',
        wikipedia_url: sp.wiki.pageUrl,
        audio_url: primaryAudio?.file || '',
        audio_title: primaryAudio?.title || '',
        audio_credit: primaryAudio?.artist || '',
        audio_license: primaryAudio?.license || '',
        audio_page: primaryAudio?.pageUrl || '',
      };
      speciesDocs.push({ _id: `species_${sp.key}`, title: sp.name, text: sp.wiki.text, ...meta });
      fieldDocs.push({ _id: `species_${sp.key}`, title: sp.name, text: sp.wiki.text, embedding: vec, ...meta });
      speciesIndex.push({
        key: sp.key, name: sp.name, sci: sp.sci, image: sp.image, wikipedia_url: sp.wiki.pageUrl,
        summary: sp.wiki.text.slice(0, 300),
        audio: sp.audioMetas.map((a) => ({ url: a.file, title: a.title, credit: a.artist, license: a.license, pageUrl: a.pageUrl })),
      });
    } else {
      fieldDocs.push({
        _id: `audio_${sp.key}_${audio.index}`,
        title: `Field recording — ${sp.name}`,
        text: 'Field recording of bird song and call notes.',
        doc_type: 'audio',
        species_key: sp.key,
        common_name: sp.name,
        scientific_name: sp.sci,
        image: sp.image || '',
        wikipedia_url: sp.wiki.pageUrl,
        audio_url: audio.file,
        audio_title: audio.title,
        audio_credit: audio.artist,
        audio_license: audio.license,
        audio_page: audio.pageUrl,
        embedding: vec,
      });
    }
  }

  // Demo audio = first cardinal clip
  const card = speciesMeta.find((s) => s.key === 'northern_cardinal');
  if (card?.audioMetas?.[0]) {
    fs.copyFileSync(card.audioMetas[0].localPath, path.join(AUDIO_DIR, 'demo_cardinal.mp3'));
  }

  const corpus = {
    generatedAt: new Date().toISOString(),
    embeddingModel: 'gemini-embedding-2',
    dimension: DIM,
    speciesDocs,
    fieldDocs,
  };
  fs.writeFileSync(path.join(DATA_DIR, 'corpus.json'), JSON.stringify(corpus));
  fs.writeFileSync(path.join(DATA_DIR, 'species.json'), JSON.stringify(speciesIndex, null, 2));
  console.log(`\nWrote corpus: ${speciesDocs.length} species docs, ${fieldDocs.length - speciesDocs.length} audio docs`);
  console.log(`Species with audio: ${speciesIndex.filter((s) => s.audio.length).length}/${speciesIndex.length}`);
  console.log(`corpus.json size: ${(fs.statSync(path.join(DATA_DIR, 'corpus.json')).size / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
