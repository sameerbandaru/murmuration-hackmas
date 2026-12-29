#!/usr/bin/env node
/**
 * Track Fly.io Hackmas posts on X via the Mindcase Twitter/X API.
 *
 * Why: Hackmas posts must tag @flydotio, so every valid entry is discoverable by
 * searching @flydotio mentions. (A plain "hackmas" search is polluted by
 * Context.dev's unrelated hackathon at hackmas.dev.)
 *
 * Usage:
 *   node scripts/track_hackmas.mjs             # incremental (uses cache)
 *   node scripts/track_hackmas.mjs --refresh   # refetch everything
 *
 * Reads MINDCASE_API_KEY from the environment or from .env (gitignored).
 * Writes:
 *   research/snapshots/<timestamp>.json   full merged snapshot
 *   research/latest.json                  latest summary
 *   research/report.md                    human-readable competitive report
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESEARCH_DIR = path.join(ROOT, 'research');
const CACHE_DIR = path.join(RESEARCH_DIR, 'cache');
const SNAPSHOT_DIR = path.join(RESEARCH_DIR, 'snapshots');

const API = 'https://api.mindcase.co/v1';
const HANDLE = (process.env.HACKMAS_HANDLE || 'flydotio').toLowerCase();
const START_DAY = process.env.HACKMAS_START || '2026-12-24';
const CACHE_TTL_MS = Number(process.env.HACKMAS_CACHE_TTL_MIN || 90) * 60 * 1000;
const REFRESH = process.argv.includes('--refresh');
const QUIET = process.argv.includes('--quiet');

// ---------------------------------------------------------------------------
// env + utils
// ---------------------------------------------------------------------------

function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const log = (...args) => { if (!QUIET) console.log(...args); };
const dayStr = (date) => date.toISOString().slice(0, 10);
const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayStr(d);
};
const sha1 = (value) => crypto.createHash('sha1').update(value).digest('hex').slice(0, 10);
const ensureDir = (dir) => fs.mkdirSync(dir, { recursive: true });
const readJson = (file, fallback = null) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
};
const writeJson = (file, value) => {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
};
const clean = (text = '') => text
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const md = (text = '', max = 260) => {
  const t = clean(text).replace(/\|/g, '\\|');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

// ---------------------------------------------------------------------------
// Mindcase client
// ---------------------------------------------------------------------------

let spend = 0;
let fetched = 0;

async function runAgent(apiId, params) {
  const key = process.env.MINDCASE_API_KEY;
  if (!key) throw new Error('MINDCASE_API_KEY is not set (put it in .env)');
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

  const start = await fetch(`${API}/data/${apiId}/run?wait=true`, {
    method: 'POST', headers, body: JSON.stringify({ params }),
  });
  let result = await start.json();
  if (!start.ok) throw new Error(`Mindcase ${start.status}: ${JSON.stringify(result).slice(0, 300)}`);

  let guard = 0;
  let notFound = 0;
  while (['queued', 'running'].includes(result.status) && guard++ < 90) {
    await new Promise((r) => setTimeout(r, 2000));
    const poll = await fetch(`${API}/jobs/${result.job_id}/results`, { headers });
    // a freshly created job can briefly return 404 before results are addressable
    if (poll.status === 404 && notFound++ < 5) continue;
    result = await poll.json();
    if (!poll.ok) throw new Error(`Mindcase poll ${poll.status}: ${JSON.stringify(result).slice(0, 300)}`);
  }
  if (result.status !== 'completed') {
    throw new Error(`Mindcase run ${result.job_id || ''} ended ${result.status}: ${result.error || ''}`);
  }
  spend += Number(result.usd_charged || 0);
  fetched += 1;
  return Array.isArray(result.data) ? result.data : [];
}

async function cachedQuery(name, params, { immutable = false } = {}) {
  const file = path.join(CACHE_DIR, `${name}.json`);
  const cached = readJson(file);
  const age = cached ? Date.now() - new Date(cached.fetchedAt).getTime() : Infinity;
  if (!REFRESH && cached && (immutable || age < CACHE_TTL_MS)) {
    return cached.rows || [];
  }
  log(`  fetch ${name} (${params.query || params.inputs})`);
  const rows = await runAgent('twitter/tweets', params);
  writeJson(file, { name, params, fetchedAt: new Date().toISOString(), rows });
  return rows;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

const isOfficial = (t) => (t.author?.handle || '').toLowerCase() === HANDLE;
const mentionsHandle = (t, handle = HANDLE) =>
  (t.mentions || []).some((m) => (m.handle || '').toLowerCase().replace(/^@/, '') === handle);

function fullText(t) {
  return clean([t.tweetText, t.quotedTweetText, t.retweetedTweetText].filter(Boolean).join(' '));
}

function isPinecone(t) {
  return /pinecone|pg_pinecone/i.test(fullText(t)) || mentionsHandle(t, 'pinecone');
}

function isMurmuration(t) {
  const haystack = `${fullText(t)} ${(t.outboundLinks || []).join(' ')}`.toLowerCase();
  return /murmuration-cak42|murmuration-hackmas|sameerbandaru|murmuration/.test(haystack)
    && (mentionsHandle(t) || /flydotio|fly\.io/.test(haystack));
}

/**
 * A project entry is a non-official @flydotio mention that looks like a
 * submission/demo rather than chatter. Thread continuations by the same author
 * are kept (they add Pinecone detail) and grouped by conversationId later.
 */
function isSubmission(t) {
  if (isOfficial(t)) return false;
  if (!mentionsHandle(t)) return false;
  const text = fullText(t);
  const links = (t.outboundLinks || []).join(' ');
  const hasMedia = (t.tweetMedia || []).length > 0;
  const hasHackmas = /hack-?mas/i.test(text);
  const hasDemoLink = /sprites\.app/i.test(links);
  const firstPersonBuild = /\b(i built|i made|i turned|i gave|i wrote|built|building|launching|meet|my (personal )?agent|my hack-?mas|i'm building)\b/i.test(text);
  const buildSignal = hasHackmas || hasDemoLink || (firstPersonBuild && /sprites?|fly\.io|connector|agent/i.test(text));

  if (t.isReply && !t.isQuote) {
    const ownThread = (t.replyToHandle || '').toLowerCase() === (t.author?.handle || '').toLowerCase();
    if (!ownThread) return false; // replies to flydotio / other people are chatter unless quoted
    // Same-author thread continuation: keep only if it adds substance.
    if (!buildSignal) return false;
    if (!hasMedia && !links && text.length < 120) return false;
    return true;
  }

  if (!buildSignal) return false;
  if (text.length < 60 && !links && !hasMedia) return false;
  if (/^(merry|happy|yo\b|this is|sounds like|good luck|can't wait|congrats|let'?s go|done\b|ok\b)/i.test(text)) return false;
  if (/^@?\w*\s*(hackmas|hack-mas) (is|looks) (fun|actually)/i.test(text)) return false;
  return true;
}

const hasCodeLink = (t) => (t.outboundLinks || []).some((u) => /github\.com|gitlab\.com/i.test(u));
const hasDemoLink = (t) => (t.outboundLinks || []).some((u) => /sprites\.app|fly\.dev|vercel\.app|netlify\.app|github\.io|youtu\.?be|youtube\.com/i.test(u));
const hasVideo = (t) => (t.tweetMedia || []).some((m) => /video/i.test(m.mediaType || ''));

// ---------------------------------------------------------------------------
// Fetch all data
// ---------------------------------------------------------------------------

async function collect() {
  ensureDir(RESEARCH_DIR); ensureDir(CACHE_DIR); ensureDir(SNAPSHOT_DIR);
  const today = dayStr(new Date());
  const days = [];
  for (let d = START_DAY; d <= today; d = addDays(d, 1)) days.push(d);
  const tomorrow = addDays(today, 1);
  const recentCutoff = addDays(today, -1); // today and yesterday keep refreshing

  log(`Tracking @${HANDLE} mentions ${START_DAY}..${today} (${days.length} days)`);
  const all = [];
  const push = (rows, source) => {
    for (const row of rows || []) {
      if (!row || !row.tweetId) continue;
      all.push({ ...row, _source: source, _fetchedAt: new Date().toISOString() });
    }
  };

  for (const day of days) {
    const next = addDays(day, 1);
    const immutable = day < recentCutoff;
    const base = `@${HANDLE} since:${day} until:${next}`;
    const nonReply = await cachedQuery(`mentions_${day}_top`, { query: `${base} -filter:replies`, maxResults: 100 }, { immutable });
    const replies = await cachedQuery(`mentions_${day}_replies`, { query: `${base} filter:replies`, maxResults: 100 }, { immutable });
    push(nonReply, `mentions:${day}`);
    push(replies, `mentions:${day}`);
  }

  const official = await cachedQuery('official_timeline', {
    query: `from:${HANDLE} since:${START_DAY} until:${tomorrow}`, maxResults: 100,
  });
  push(official, 'official');

  // Dedicated Pinecone search: X mention search can omit some same-author
  // thread replies that mention @flydotio only in the body, so this catches
  // Pinecone details (e.g. audio/hybrid-search replies) reliably.
  const pineconeMentions = await cachedQuery('pinecone_mentions', {
    query: `@pinecone (hackmas OR sprites OR flydotio) since:${START_DAY} until:${tomorrow}`, maxResults: 100,
  }, { immutable: false });
  push(pineconeMentions, 'pinecone');

  const ours = await cachedQuery('ours_search', {
    query: 'murmuration-cak42 OR murmuration-hackmas OR sameerbandaru OR "Murmuration"',
    maxResults: 100, dateFrom: '2026-12-20',
  });
  push(ours, 'ours');

  // Merge duplicates by tweetId, keeping the row with the most engagement
  // (or the freshest fetch) so snapshot deltas stay monotonic.
  const byId = new Map();
  const score = (t) => (t.views || 0) + (t.likes || 0) * 10 + (t.retweets || 0) * 20;
  for (const t of all) {
    const prev = byId.get(t.tweetId);
    if (!prev || score(t) >= score(prev)) byId.set(t.tweetId, t);
  }
  const tweets = [...byId.values()].sort((a, b) => new Date(a.postedDate) - new Date(b.postedDate));
  return { tweets, days };
}

// ---------------------------------------------------------------------------
// Analyse
// ---------------------------------------------------------------------------

function buildSummary(tweets, previous) {
  const official = tweets.filter(isOfficial).sort((a, b) => new Date(a.postedDate) - new Date(b.postedDate));
  const flyMentions = tweets.filter((t) => mentionsHandle(t) && !isOfficial(t));
  const submissionTweets = flyMentions.filter(isSubmission);
  const pineconeTweets = submissionTweets.filter(isPinecone);

  // Group submission tweets into projects by conversationId, and pull in the
  // author's other thread replies in the same conversation (some Pinecone
  // details live in replies that don't mention @flydotio in the body).
  const convTweets = new Map();
  for (const t of tweets) {
    if (isOfficial(t)) continue;
    const key = t.conversationId || t.tweetId;
    if (!convTweets.has(key)) convTweets.set(key, []);
    convTweets.get(key).push(t);
  }
  const projectsMap = new Map();
  for (const t of submissionTweets) {
    const key = t.conversationId || t.tweetId;
    if (!projectsMap.has(key)) projectsMap.set(key, { key, tweets: [] });
    projectsMap.get(key).tweets.push(t);
  }
  const projects = [...projectsMap.values()].map(({ key, tweets: seed }) => {
    const handles = new Set(seed.map((t) => (t.author?.handle || '').toLowerCase()));
    const group = [...new Map([
      ...seed,
      ...(convTweets.get(key) || []).filter((t) => handles.has((t.author?.handle || '').toLowerCase())),
    ].map((t) => [t.tweetId, t])).values()];
    const main = group.find((t) => !t.isReply) || [...group].sort((a, b) => (b.views || 0) - (a.views || 0))[0];
    const author = main.author || {};
    const links = [...new Set(group.flatMap((t) => t.outboundLinks || []))];
    const pineconeDetail = group.filter(isPinecone);
    return {
      key,
      handle: author.handle,
      name: author.name,
      followers: author.followers || 0,
      postedDate: main.postedDate,
      views: Math.max(...group.map((t) => t.views || 0)),
      likes: Math.max(...group.map((t) => t.likes || 0)),
      retweets: Math.max(...group.map((t) => t.retweets || 0)),
      replies: Math.max(...group.map((t) => t.replies || 0)),
      media: group.some((t) => (t.tweetMedia || []).length > 0),
      video: group.some(hasVideo),
      code: group.some(hasCodeLink),
      demo: group.some(hasDemoLink),
      pinecone: group.some(isPinecone),
      text: clean(main.tweetText),
      links,
      tweetUrls: group.map((t) => t.tweetUrl),
      pineconeText: pineconeDetail.map((t) => clean(t.tweetText)).join(' '),
      tweetIds: group.map((t) => t.tweetId),
      _tweets: group,
    };
  });

  const ourTweets = tweets.filter(isMurmuration).filter((t) => !isOfficial(t));
  const byDay = {};
  for (const t of tweets) {
    const d = (t.postedDate || '').slice(0, 10);
    if (!d) continue;
    byDay[d] ||= { mentions: 0, projects: new Set(), pineconeProjects: new Set(), official: 0 };
    if (isOfficial(t)) byDay[d].official += 1;
    else if (mentionsHandle(t)) byDay[d].mentions += 1;
  }
  for (const p of projects) {
    const d = (p.postedDate || '').slice(0, 10);
    if (!byDay[d]) continue;
    byDay[d].projects.add(p.key);
    if (p.pinecone) byDay[d].pineconeProjects.add(p.key);
  }

  // Engagement deltas vs previous snapshot.
  const deltas = [];
  if (previous?.tweets) {
    const prevById = new Map(previous.tweets.map((t) => [t.tweetId, t]));
    for (const t of tweets) {
      const p = prevById.get(t.tweetId);
      if (!p) continue;
      const dv = (t.views || 0) - (p.views || 0);
      const dl = (t.likes || 0) - (p.likes || 0);
      const dr = (t.replies || 0) - (p.replies || 0);
      const drt = (t.retweets || 0) - (p.retweets || 0);
      if (dv || dl || dr || drt) {
        deltas.push({
          tweetId: t.tweetId, handle: t.author?.handle, tweetUrl: t.tweetUrl,
          isOfficial: isOfficial(t), isOurs: isMurmuration(t), isPinecone: isPinecone(t),
          views: t.views || 0, likes: t.likes || 0, dv, dl, dr, drt,
          text: clean(t.tweetText).slice(0, 180),
        });
      }
    }
  }

  const strip = (p) => { const { _tweets, ...rest } = p; return rest; };
  const projectsOut = projects.map(strip);
  const pineconeProjects = projectsOut.filter((p) => p.pinecone)
    .sort((a, b) => (b.views + b.likes * 10) - (a.views + a.likes * 10));

  const summary = {
    generatedAt: new Date().toISOString(),
    window: { from: START_DAY, to: dayStr(new Date()) },
    handle: HANDLE,
    totals: {
      tweetsCollected: tweets.length,
      flyMentions: flyMentions.length,
      uniqueMentionAuthors: new Set(flyMentions.map((t) => t.author?.handle)).size,
      projects: projectsOut.length,
      projectAuthors: new Set(projectsOut.map((p) => p.handle)).size,
      pineconeProjects: pineconeProjects.length,
      videoProjects: projectsOut.filter((p) => p.video).length,
      mediaProjects: projectsOut.filter((p) => p.media).length,
      codeProjects: projectsOut.filter((p) => p.code).length,
      demoProjects: projectsOut.filter((p) => p.demo).length,
      officialPosts: official.length,
      ourPosts: ourTweets.length,
    },
    byDay: Object.fromEntries(Object.entries(byDay).sort().map(([d, v]) => [d, {
      mentions: v.mentions, projects: v.projects.size, pineconeProjects: v.pineconeProjects.size, official: v.official,
    }])),
    official: official.map((t) => ({
      postedDate: t.postedDate, tweetUrl: t.tweetUrl, views: t.views, likes: t.likes,
      text: clean(t.tweetText), links: t.outboundLinks || [],
    })),
    topProjects: [...projectsOut].sort((a, b) => (b.views + b.likes * 10) - (a.views + a.likes * 10)).slice(0, 20),
    pineconeProjects,
    ourTweets: ourTweets.map((t) => ({
      postedDate: t.postedDate, tweetUrl: t.tweetUrl, handle: t.author?.handle, views: t.views,
      likes: t.likes, retweets: t.retweets, replies: t.replies, text: clean(t.tweetText),
    })),
    deltas: deltas.sort((a, b) => b.dv - a.dv).slice(0, 25),
    projects: projectsOut,
  };
  return summary;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

function renderReport(summary, meta) {
  const s = summary;
  const t = s.totals;
  const lines = [];
  const row = (cols) => `| ${cols.join(' | ')} |`;
  const linkList = (p) => p.links.slice(0, 3).map((u) => `<${u}>`).join(' ');

  lines.push('# Fly.io Hackmas — X competitive tracker');
  lines.push('');
  lines.push(`Generated **${s.generatedAt}** · window **${s.window.from} → ${s.window.to}** · source: Mindcase Twitter/X API`);
  lines.push(`Queries searched: \`@${s.handle}\` mentions per day (top-level + replies), \`from:${s.handle}\`, and a Murmuration/self search.`);
  lines.push('');

  lines.push('## Snapshot');
  lines.push('');
  lines.push(row(['Metric', 'Count']));
  lines.push(row(['---', '---:']));
  lines.push(row(['@flydotio mentions (non-official)', t.flyMentions]));
  lines.push(row(['Unique authors mentioning @flydotio', t.uniqueMentionAuthors]));
  lines.push(row(['Project threads detected', t.projects]));
  lines.push(row(['Unique project authors', t.projectAuthors]));
  lines.push(row(['**Pinecone projects**', `**${t.pineconeProjects}**`]));
  lines.push(row(['Projects with video', t.videoProjects]));
  lines.push(row(['Projects with any media', t.mediaProjects]));
  lines.push(row(['Projects with code link', t.codeProjects]));
  lines.push(row(['Projects with demo link', t.demoProjects]));
  lines.push(row(['Official @flydotio posts', t.officialPosts]));
  lines.push(row(['Murmuration posts found', t.ourPosts]));
  lines.push('');

  lines.push('## Volume by day');
  lines.push('');
  lines.push(row(['Day', 'Mentions', 'Projects', 'Pinecone projects', 'Official posts']));
  lines.push(row(['---', '---:', '---:', '---:', '---:']));
  for (const [day, v] of Object.entries(s.byDay)) {
    lines.push(row([day, v.mentions, v.projects, v.pineconeProjects, v.official]));
  }
  lines.push('');

  lines.push('## Official @flydotio posts');
  lines.push('');
  for (const p of s.official) {
    lines.push(`- **${p.postedDate?.slice(0, 16).replace('T', ' ')}** · ${p.views} views · ${p.likes} likes — ${md(p.text, 320)} ${p.tweetUrl}`);
    if (p.links.length) lines.push(`  - ${p.links.map((u) => `<${u}>`).join(' ')}`);
  }
  lines.push('');

  lines.push('## Pinecone leaderboard (the bar for the AirPods Pro 3)');
  lines.push('');
  if (!s.pineconeProjects.length) lines.push('_No Pinecone projects detected yet._');
  s.pineconeProjects.forEach((p, i) => {
    lines.push(`### ${i + 1}. @${p.handle} — ${p.views} views · ${p.likes} likes · ${p.retweets} RT · ${p.replies} replies`);
    lines.push('');
    lines.push(`- Posted: ${p.postedDate?.slice(0, 16).replace('T', ' ')} · followers: ${p.followers} · media: ${p.video ? 'video' : p.media ? 'image' : 'none'} · code: ${p.code ? 'yes' : 'no'} · demo: ${p.demo ? 'yes' : 'no'}`);
    lines.push(`- Text: ${md(p.text, 500)}`);
    if (p.pineconeText && p.pineconeText !== p.text) lines.push(`- Pinecone thread detail: ${md(p.pineconeText, 600)}`);
    if (p.links.length) lines.push(`- Links: ${p.links.slice(0, 5).map((u) => `<${u}>`).join(' ')}`);
    lines.push(`- Tweet: ${p.tweetUrls[0]}`);
    lines.push('');
  });

  lines.push('## Top projects overall');
  lines.push('');
  lines.push(row(['#', 'Project author', 'Views', 'Likes', 'RT', 'Media', 'Pinecone', 'Pitch']));
  lines.push(row(['---:', '---', '---:', '---:', '---:', '---', '---', '---']));
  s.topProjects.forEach((p, i) => {
    lines.push(row([
      i + 1, `@${p.handle} (${p.followers})`, p.views, p.likes, p.retweets,
      p.video ? 'video' : p.media ? 'image' : '—', p.pinecone ? '✅' : '—', md(p.text, 150),
    ]));
  });
  lines.push('');

  lines.push('## Murmuration (our project)');
  lines.push('');
  if (!s.ourTweets.length) {
    lines.push('⚠️ **No public X post found for Murmuration** in the tracked window. The rules require posting a demo and tagging @flydotio; until that exists there is no discoverable entry in this tracker.');
  } else {
    for (const p of s.ourTweets) {
      lines.push(`- ${p.postedDate} · @${p.handle} · ${p.views} views · ${p.likes} likes · ${p.retweets} RT · ${p.replies} replies — ${md(p.text, 280)} ${p.tweetUrl}`);
    }
  }
  lines.push('');

  if (s.deltas.length) {
    lines.push('## Engagement deltas since previous snapshot');
    lines.push('');
    lines.push(row(['Δ views', 'Δ likes', 'Δ RT', 'Δ replies', 'Who', 'Flags', 'Text']));
    lines.push(row(['---:', '---:', '---:', '---:', '---', '---', '---']));
    for (const d of s.deltas.slice(0, 15)) {
      const flags = [d.isOfficial && 'official', d.isPinecone && 'pinecone', d.isOurs && 'ours'].filter(Boolean).join(', ');
      lines.push(row([`+${d.dv}`, `+${d.dl}`, `+${d.drt}`, `+${d.dr}`, `@${d.handle}`, flags || '—', md(d.text, 90)]));
    }
    lines.push('');
  }

  lines.push('---');
  lines.push(`This run fetched ${meta.fetched} queries, spend $${meta.spend.toFixed(4)}. Cache: \`research/cache\` (TTL ${Math.round(CACHE_TTL_MS / 60000)} min for recent days; older days immutable).`);
  lines.push('');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  loadDotEnv();
  const { tweets } = await collect();

  const prevSnapshots = fs.existsSync(SNAPSHOT_DIR)
    ? fs.readdirSync(SNAPSHOT_DIR).filter((f) => /^\d{4}-\d{2}-\d{2}T.*\.json$/.test(f)).sort()
    : [];
  const previous = prevSnapshots.length
    ? readJson(path.join(SNAPSHOT_DIR, prevSnapshots[prevSnapshots.length - 1]))
    : readJson(path.join(RESEARCH_DIR, 'latest.json'));

  const summary = buildSummary(tweets, previous);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  writeJson(path.join(SNAPSHOT_DIR, `${stamp}.json`), { ...summary, tweets });
  writeJson(path.join(RESEARCH_DIR, 'latest.json'), { ...summary, tweets });
  fs.writeFileSync(path.join(RESEARCH_DIR, 'report.md'), renderReport(summary, { fetched, spend }));

  const t = summary.totals;
  log('');
  log(`Done: ${t.projects} projects (${t.pineconeProjects} Pinecone) · ${t.flyMentions} @${HANDLE} mentions · ${t.ourPosts} Murmuration posts`);
  log(`Fetched ${fetched} queries · spend $${spend.toFixed(4)}`);
  log(`Report: research/report.md · snapshot: research/snapshots/${stamp}.json`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
