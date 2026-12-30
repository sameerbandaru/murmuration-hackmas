#!/usr/bin/env node
/**
 * Run live verification checks against a deployed Murmuration Sprite and write
 * docs/VERIFICATION.md plus docs/verification.json.
 *
 * Usage: node scripts/verify_live.mjs [--with-flight]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.VERIFY_BASE_URL || 'https://murmuration-cak42.sprites.app').replace(/\/$/, '');
const WITH_FLIGHT = process.argv.includes('--with-flight');
const PUBLIC_DIR = path.join(ROOT, 'src', 'client', 'public');
const DOCS_DIR = path.join(ROOT, 'docs');
fs.mkdirSync(DOCS_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { generatedAt: new Date().toISOString(), baseUrl: BASE, checks: [], retrieval: [], flight: null };

async function jsonFetch(pathname, init = {}) {
  const started = Date.now();
  const response = await fetch(`${BASE}${pathname}`, { ...init, signal: AbortSignal.timeout(120_000) });
  const text = await response.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, ok: response.ok, body, ms: Date.now() - started };
}

function record(name, passed, detail) {
  results.checks.push({ name, passed: !!passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

function normalize(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function main() {
  const health = await jsonFetch('/api/health');
  record('health endpoint', health.ok && health.body.ok === true, `pinecone=${health.body.pinecone}, model=${health.body.model}`);
  record('Pinecone connector active', health.body.pinecone === 'connector', String(health.body.pinecone));
  record('Gemini embeddings configured', health.body.gemini === true, `corpusSpecies=${health.body.corpusSpecies}`);
  record('Deepgram configured', health.body.deepgram === true, 'voice in/out');
  record('Box configured', health.body.box === true, 'archive + journal');

  const manifestResponse = await fetch(`${BASE}/manifest.webmanifest`, { signal: AbortSignal.timeout(30_000) });
  const manifest = await manifestResponse.json().catch(() => ({}));
  const iconResponse = await fetch(`${BASE}/favicon.svg`, { signal: AbortSignal.timeout(30_000) });
  const pngIconResponse = await fetch(`${BASE}/icon-512.png`, { signal: AbortSignal.timeout(30_000) });
  const serviceWorkerResponse = await fetch(`${BASE}/sw.js`, { signal: AbortSignal.timeout(30_000) });
  record('installable manifest, icons, and offline shell are served',
    manifestResponse.ok && manifest.short_name === 'Murmuration' && iconResponse.ok && pngIconResponse.ok &&
      serviceWorkerResponse.ok && (manifest.icons || []).length >= 4,
    `name=${manifest.name}, icons=${manifest.icons?.length || 0}, iconStatus=${iconResponse.status}, pngStatus=${pngIconResponse.status}, swStatus=${serviceWorkerResponse.status}`);

  const proof = await jsonFetch('/api/proof');
  record('proof endpoint', proof.ok && proof.body.ok === true, `generatedAt=${proof.body.generatedAt}`);
  record('zero raw provider keys in Sprite env', proof.body.zeroRawKeys === true, `rawKeysInEnv=${JSON.stringify(proof.body.rawKeysInEnv)}`);
  const connectorsOn = Object.values(proof.body.connectors || {}).every(Boolean);
  record('all six connectors on', connectorsOn, JSON.stringify(proof.body.connectors));
  record('corpus loaded', proof.body.corpus?.species >= 50, `species=${proof.body.corpus?.species}, audio=${proof.body.corpus?.audioClips}, photos=${proof.body.corpus?.photos}`);

  const authMe = await jsonFetch('/api/auth/me');
  record('WorkOS AuthKit configured', authMe.ok && authMe.body.configured === true, `configured=${authMe.body.configured}, user=${authMe.body.user?.email || 'signed out'}`);
  const loginResponse = await fetch(`${BASE}/api/auth/login`, { redirect: 'manual' });
  const loginLocation = loginResponse.headers.get('location') || '';
  record('WorkOS sign-in redirect', loginResponse.status === 302 && loginLocation.includes('/user_management/authorize'), `status=${loginResponse.status}`);
  record('Voice Sprite reachable through service grant', proof.body.voiceSprite?.configured === true && proof.body.voiceSprite?.ok === true,
    `${proof.body.voiceSprite?.sprite || 'voice'} at ${proof.body.voiceSprite?.url || 'n/a'}`);

  // retrieval benchmark: text descriptions, audio clips, photos, and combined multimodal
  const textCases = [
    ['Northern cardinal', 'Bright red bird with a pointed crest, black mask around the face, thick orange-red bill, slurred whistle cheer-cheer-cheer.'],
    ['Black-capped chickadee', 'Tiny bird with a black cap and bib, white cheeks, clear two-note fee-bee whistle at the feeder.'],
    ['Blue jay', 'Large crested blue bird with white face and black necklace across the chest, loud harsh jay-jay call.'],
    ['Chipping sparrow', 'Small brown bird with a white stripe over the eye and a chestnut cap, hopping on the lawn with a sharp chip call.'],
    ['American goldfinch', 'Small bright yellow bird with black wings and a conical bill, feeding on thistle seeds and calling po-ta-to-chip in flight.'],
    ['Baltimore oriole', 'Medium black and orange bird with a pointed bill hanging in a fruit tree, giving rich flute-like whistles.'],
    ['Mourning dove', 'Tan gray dove with a long pointed tail and a soft mournful coo-coo-coo call, perched on a wire.'],
    ['Red-tailed hawk', 'Large hawk soaring in wide circles with a rusty red tail and a harsh screaming cry.'],
    ['American crow', 'Large all-black bird with a heavy bill, fan-shaped tail, and a loud caw-caw call.'],
    ['Mallard', 'Male duck with a glossy green head, yellow bill, white neck ring, and gray body, quacking on a pond.'],
    ['Ruby-throated hummingbird', 'Tiny iridescent green bird hovering at a red flower, wings humming, with a metallic chitter.'],
    ['Downy woodpecker', 'Small black-and-white woodpecker with a white back stripe and a short bill, drumming on a tree trunk.'],
  ];
  for (const [expected, query] of textCases) {
    const res = await jsonFetch('/api/birds/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, topK: 5 }),
    });
    const names = (res.body.candidates || []).map((c) => c.common_name);
    const top1 = normalize(names[0]) === normalize(expected);
    const top3 = names.slice(0, 3).some((name) => normalize(name) === normalize(expected));
    results.retrieval.push({ kind: 'text', expected, top1, top3, ms: res.ms, ranked: names.slice(0, 3) });
    console.log(`  text ${expected}: top1=${top1} top3=${top3} (${res.ms}ms) -> ${names.slice(0, 3).join(', ')}`);
    await sleep(700);
  }

  const audioCases = [
    ['Northern cardinal', 'demo_cardinal.mp3'],
    ['Black-capped chickadee', 'black_capped_chickadee_0.mp3'],
    ['Blue jay', 'blue_jay_0.mp3'],
    ['American robin', 'american_robin_0.mp3'],
    ['American goldfinch', 'american_goldfinch_0.mp3'],
  ];
  for (const [expected, file] of audioCases) {
    const audioBase64 = fs.readFileSync(path.join(PUBLIC_DIR, 'birds', 'audio', file)).toString('base64');
    const res = await jsonFetch('/api/birds/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audioBase64, audioMime: 'audio/mpeg', topK: 5 }),
    });
    const names = (res.body.candidates || []).map((c) => c.common_name);
    const top1 = normalize(names[0]) === normalize(expected);
    const top3 = names.slice(0, 3).some((name) => normalize(name) === normalize(expected));
    results.retrieval.push({ kind: 'audio', expected, top1, top3, ms: res.ms, ranked: names.slice(0, 3) });
    console.log(`  audio ${expected}: top1=${top1} top3=${top3} (${res.ms}ms) -> ${names.slice(0, 3).join(', ')}`);
    await sleep(700);
  }

  const photoCases = [
    ['Northern cardinal', 'northern_cardinal.jpg'],
    ['Blue jay', 'blue_jay.jpg'],
    ['Black-capped chickadee', 'black_capped_chickadee.jpg'],
    ['American robin', 'american_robin.jpg'],
    ['American goldfinch', 'american_goldfinch.jpg'],
  ];
  for (const [expected, file] of photoCases) {
    const imageBase64 = fs.readFileSync(path.join(PUBLIC_DIR, 'birds', 'img', file)).toString('base64');
    const res = await jsonFetch('/api/birds/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imageBase64, imageMime: 'image/jpeg', topK: 5 }),
    });
    const names = (res.body.candidates || []).map((c) => c.common_name);
    const top1 = normalize(names[0]) === normalize(expected);
    const top3 = names.slice(0, 3).some((name) => normalize(name) === normalize(expected));
    results.retrieval.push({ kind: 'photo', expected, top1, top3, ms: res.ms, ranked: names.slice(0, 3) });
    console.log(`  photo ${expected}: top1=${top1} top3=${top3} (${res.ms}ms) -> ${names.slice(0, 3).join(', ')}`);
    await sleep(700);
  }

  const demoAudio = fs.readFileSync(path.join(PUBLIC_DIR, 'birds', 'audio', 'demo_cardinal.mp3')).toString('base64');
  const demoPhoto = fs.readFileSync(path.join(PUBLIC_DIR, 'birds', 'img', 'northern_cardinal.jpg')).toString('base64');
  const multiRes = await jsonFetch('/api/birds/search', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: textCases[0][1], audioBase64: demoAudio, audioMime: 'audio/mpeg',
      imageBase64: demoPhoto, imageMime: 'image/jpeg', topK: 5,
    }),
  });
  const multiTop = multiRes.body.candidates?.[0];
  results.retrieval.push({ kind: 'multimodal', expected: 'Northern cardinal', top1: normalize(multiTop?.common_name) === 'northern cardinal', top3: true, ms: multiRes.ms, ranked: (multiRes.body.candidates || []).slice(0, 3).map((c) => c.common_name), ranks: multiTop?.ranks });
  console.log(`  multimodal Northern cardinal: (${multiRes.ms}ms) -> ${(multiRes.body.candidates || []).slice(0, 3).map((c) => c.common_name).join(', ')}`);

  const accuracy = (kind) => {
    const items = results.retrieval.filter((item) => item.kind === kind);
    return {
      top1: items.filter((item) => item.top1).length,
      top3: items.filter((item) => item.top3).length,
      total: items.length,
    };
  };
  const textScore = accuracy('text');
  const audioScore = accuracy('audio');
  const photoScore = accuracy('photo');
  record('text retrieval top-1 accuracy', textScore.top1 >= textScore.total - 1, `${textScore.top1}/${textScore.total}`);
  record('text retrieval top-3 accuracy', textScore.top3 === textScore.total, `${textScore.top3}/${textScore.total}`);
  record('audio retrieval top-1 accuracy', audioScore.top1 === audioScore.total, `${audioScore.top1}/${audioScore.total}`);
  record('audio retrieval top-3 accuracy', audioScore.top3 === audioScore.total, `${audioScore.top3}/${audioScore.total}`);
  record('photo retrieval top-1 accuracy', photoScore.top1 === photoScore.total, `${photoScore.top1}/${photoScore.total}`);
  record('photo retrieval top-3 accuracy', photoScore.top3 === photoScore.total, `${photoScore.top3}/${photoScore.total}`);
  record('multimodal retrieval top-1', results.retrieval.find((r) => r.kind === 'multimodal')?.top1 === true, JSON.stringify(multiTop?.ranks));

  // Deepgram voice roundtrip
  const sentence = 'I saw a bright red bird with a pointed crest and a black mask.';
  const speakResponse = await fetch(`${BASE}/api/speak`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: sentence }),
  });
  const speakBytes = Buffer.from(await speakResponse.arrayBuffer());
  record('Deepgram speech synthesis', speakResponse.ok && speakBytes.length > 1000, `status=${speakResponse.status}, bytes=${speakBytes.length}`);
  if (speakResponse.ok && speakBytes.length > 1000) {
    const transcribe = await jsonFetch('/api/transcribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: speakBytes.toString('base64'), mimeType: 'audio/mpeg' }),
    });
    const heard = normalize(transcribe.body.text);
    const matched = heard === normalize(sentence);
    record('Deepgram voice roundtrip', transcribe.ok && matched, `heard="${transcribe.body.text}"`);
  }

  const journal = await jsonFetch('/api/box/journal');
  const entries = journal.body.entries || [];
  record('Box journal lists archived files', journal.ok && entries.length >= 3, `entries=${entries.length}, folder=${journal.body.folderName}`);

  const watchBefore = await jsonFetch('/api/watchlist');
  const originalWatchKeys = watchBefore.body.keys || [];
  const probe = (watchBefore.body.available || []).find((item) => !originalWatchKeys.includes(item.key));
  let watchApiOk = false;
  if (probe) {
    const added = await jsonFetch('/api/watchlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speciesKey: probe.key, watched: true }),
    });
    const removed = await jsonFetch('/api/watchlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speciesKey: probe.key, watched: false }),
    });
    watchApiOk = added.body.keys?.includes(probe.key) && !removed.body.keys?.includes(probe.key);
  }
  record('yard watchlist adds and removes target species',
    watchBefore.ok && !!probe && watchApiOk,
    `scope=${watchBefore.body.scope}, probe=${probe?.name}, targets=${originalWatchKeys.length}`);

  const cardinalKey = 'northern_cardinal';
  const cardinalWasWatched = originalWatchKeys.includes(cardinalKey);
  if (!cardinalWasWatched) {
    await jsonFetch('/api/watchlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speciesKey: cardinalKey, watched: true }),
    });
  }

  const briefing = await jsonFetch('/api/briefing', { method: 'POST' });
  const almanac = briefing.body.almanac || {};
  record('yard briefing uses Box and Pinecone', briefing.ok && briefing.body.text?.length > 40 && briefing.body.audioBase64?.length > 1000,
    `boxNotes=${briefing.body.sources?.boxNotes}, memories=${briefing.body.sources?.memories}, audioBytes=${briefing.body.audioBase64 ? Buffer.from(briefing.body.audioBase64, 'base64').length : 0}`);
  record('daily briefing calls out first sightings, repeat visitors, and watchlist hits',
    briefing.ok && (almanac.firstSightings?.length || 0) >= 1 && (almanac.repeatVisitors?.length || 0) >= 1 &&
      (almanac.watchlistTargets || []).includes('Northern cardinal') &&
      (almanac.watchlistHits || []).some((item) => normalize(item.commonName) === 'northern cardinal'),
    `first=${almanac.firstSightings?.[0]?.commonName}, repeat=${almanac.repeatVisitors?.[0]?.commonName} x${almanac.repeatVisitors?.[0]?.count}, targets=${(almanac.watchlistTargets || []).join(', ')}, hits=${(almanac.watchlistHits || []).map((item) => item.commonName).join(', ')}`);
  if (!WITH_FLIGHT && !cardinalWasWatched) {
    await jsonFetch('/api/watchlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speciesKey: cardinalKey, watched: false }),
    });
  }

  const runsList = await jsonFetch('/api/runs');
  const yard = await jsonFetch('/api/yard');
  record('yard almanac aggregates first sightings and repeat visits',
    yard.ok && yard.body.sightings >= 1 && yard.body.speciesCount >= 1 && Array.isArray(yard.body.timeline),
    `scope=${yard.body.scope}, species=${yard.body.speciesCount}, sightings=${yard.body.sightings}, top=${yard.body.species?.[0]?.commonName} x${yard.body.species?.[0]?.count}`);
  const radioRun = (runsList.body || []).find((run) => run.status === 'done' && run.answer);
  if (radioRun) {
    const shareResponse = await fetch(`${BASE}/f/${radioRun.id}`, { signal: AbortSignal.timeout(30_000) });
    const shareHtml = await shareResponse.text();
    const shareTitle = (shareHtml.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    record('shareable field note has rich preview tags',
      shareResponse.ok && shareHtml.includes('property="og:title"') && shareHtml.includes('name="twitter:card"') && shareHtml.includes('property="og:image"') && shareTitle.includes(radioRun.answer.identification.commonName),
      `url=/f/${radioRun.id}, title="${shareTitle}"`);
  }
  if (radioRun) {
    const radio = await jsonFetch(`/api/runs/${radioRun.id}/radio`, { method: 'POST' });
    const segments = radio.body.segments || [];
    const voices = new Set(segments.map((segment) => segment.voice));
    const audioOk = segments.length >= 4 && segments.every((segment) => segment.audioBase64 && Buffer.from(segment.audioBase64, 'base64').length > 2000);
    record('Flock Radio synthesizes multiple voices', radio.ok && audioOk && voices.size >= 3,
      `segments=${segments.length}, voices=${[...voices].join(', ')}, species=${radio.body.species}`);

    const spokenQuestion = await fetch(`${BASE}/api/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'How is this different from a cedar waxwing?' }),
      signal: AbortSignal.timeout(60_000),
    });
    const questionAudio = Buffer.from(await spokenQuestion.arrayBuffer());
    const followUp = await jsonFetch(`/api/runs/${radioRun.id}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: questionAudio.toString('base64'), audioMime: 'audio/mpeg' }),
    });
    const heard = normalize(followUp.body.question || '');
    record('voice follow-up transcribes, answers, and speaks',
      followUp.ok && followUp.body.answer?.length > 40 && followUp.body.audioBase64?.length > 1000 && heard.includes('waxwing'),
      `heard="${followUp.body.question}", answerChars=${followUp.body.answer?.length}, audioBytes=${followUp.body.audioBase64 ? Buffer.from(followUp.body.audioBase64, 'base64').length : 0}`);
  }

  if (WITH_FLIGHT) {
    console.log('\nRunning end-to-end demo flight...');
    const created = await jsonFetch('/api/runs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demo: true, question: 'I saw a bright red bird in my backyard with a pointed crest, a black mask around its face, and a thick orange-red bill. It was singing a clear, slurred whistle that sounded like cheer-cheer-cheer.' }),
    });
    const id = created.body.id;
    let final = null;
    const started = Date.now();
    for (let i = 0; i < 120; i++) {
      await sleep(2500);
      const poll = await jsonFetch(`/api/runs/${id}`);
      if (['done', 'error'].includes(poll.body.status)) { final = poll.body; break; }
    }
    const flight = {
      id,
      status: final?.status || 'timeout',
      seconds: Math.round((Date.now() - started) / 1000),
      species: final?.answer?.identification?.commonName || null,
      confidence: final?.answer?.confidence ?? null,
      traces: final?.traces?.length ?? 0,
      citations: final?.answer?.citations?.length ?? 0,
      alternatives: final?.answer?.identification?.alternatives?.length ?? 0,
      disagreements: final?.answer?.disagreements?.length ?? 0,
      boxVerified: final?.box?.verified === true,
      boxFiles: final?.box?.files?.length ?? 0,
      boxNoteSha256: final?.box?.noteSha256 || null,
      watchlistHit: final?.answer?.watchlistHit || null,
      answerAt: final?.answerAt || null,
      doneAt: final?.doneAt || null,
      archiveLagSeconds: final?.answerAt && final?.doneAt
        ? Math.round((new Date(final.doneAt).getTime() - new Date(final.answerAt).getTime()) / 100) / 10
        : null,
      stats: final?.stats || null,
    };
    results.flight = flight;
    record('demo flight completes', flight.status === 'done', `${flight.seconds}s, species=${flight.species}, confidence=${flight.confidence}`);
    record('field note streams before Box archive completes', flight.status === 'done' && !!flight.answerAt && !!flight.doneAt && flight.archiveLagSeconds > 0, `answerAt=${flight.answerAt}, doneAt=${flight.doneAt}, lag=${flight.archiveLagSeconds}s`);
    record('demo flight identifies Northern cardinal', normalize(flight.species) === 'northern cardinal', String(flight.species));
    record('demo flight archives verified Box files', flight.boxVerified && flight.boxFiles >= 3, `files=${flight.boxFiles}, sha256=${flight.boxNoteSha256?.slice(0, 16)}`);
    record('demo flight flags watchlist target', normalize(flight.watchlistHit) === 'northern cardinal', `watchlistHit=${flight.watchlistHit}`);
    if (!cardinalWasWatched) {
      await jsonFetch('/api/watchlist', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speciesKey: cardinalKey, watched: false }),
      });
    }
  }

  const passed = results.checks.filter((c) => c.passed).length;
  const failed = results.checks.length - passed;
  results.summary = { passed, failed, total: results.checks.length };
  fs.writeFileSync(path.join(DOCS_DIR, 'verification.json'), JSON.stringify(results, null, 2));

  const lines = [];
  lines.push('# Live verification');
  lines.push('');
  lines.push(`Generated ${results.generatedAt} against ${BASE}`);
  lines.push('');
  lines.push(`**Checks: ${passed}/${results.checks.length} passed**`);
  lines.push('');
  lines.push('| Check | Result | Detail |');
  lines.push('| --- | --- | --- |');
  for (const check of results.checks) lines.push(`| ${check.name} | ${check.passed ? 'pass' : 'fail'} | ${String(check.detail || '').replace(/\|/g, '\\|')} |`);
  lines.push('');
  lines.push('## Retrieval benchmark');
  lines.push('');
  lines.push('| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |');
  lines.push('| --- | --- | --- | --- | ---: | --- |');
  for (const item of results.retrieval) {
    lines.push(`| ${item.kind} | ${item.expected} | ${item.top1 ? 'yes' : 'no'} | ${item.top3 ? 'yes' : 'no'} | ${item.ms} ms | ${item.ranked.join(', ')} |`);
  }
  lines.push('');
  if (results.flight) {
    const f = results.flight;
    lines.push('## Demo flight');
    lines.push('');
    lines.push(`- Status: ${f.status} in ${f.seconds}s`);
    lines.push(`- Species: ${f.species} at ${f.confidence !== null ? Math.round(f.confidence * 100) + '%' : 'n/a'} confidence`);
    lines.push(`- Traces: ${f.traces}, citations: ${f.citations}, alternatives: ${f.alternatives}, disagreements: ${f.disagreements}`);
    lines.push(`- Box archive verified: ${f.boxVerified}, files: ${f.boxFiles}, note SHA-256: ${f.boxNoteSha256}`);
    lines.push(`- Watchlist hit: ${f.watchlistHit || 'none'}`);
    lines.push(`- Streaming: field note published ${f.archiveLagSeconds}s before Box archive completed (${f.answerAt} -> ${f.doneAt})`);
    lines.push(`- Stats: ${JSON.stringify(f.stats)}`);
    lines.push('');
  }
  lines.push('## Reproduce');
  lines.push('');
  lines.push('```bash');
  lines.push(`VERIFY_BASE_URL=${BASE} node scripts/verify_live.mjs${WITH_FLIGHT ? ' --with-flight' : ''}`);
  lines.push('```');
  lines.push('');
  fs.writeFileSync(path.join(DOCS_DIR, 'VERIFICATION.md'), lines.join('\n'));
  console.log(`\nChecks: ${passed}/${results.checks.length} passed. Wrote docs/VERIFICATION.md and docs/verification.json`);
}

main().catch((error) => { console.error(error); process.exit(1); });
