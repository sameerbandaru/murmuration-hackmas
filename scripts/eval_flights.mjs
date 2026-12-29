#!/usr/bin/env node
/**
 * Run a fixed golden-flight evaluation against the deployed Murmuration app
 * and write docs/EVALS.md, docs/evals.json, and docs/eval-history.json.
 *
 * Usage: node scripts/eval_flights.mjs [--live]
 * Without --live it scores the latest existing runs that match each golden prompt.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.EVAL_BASE_URL || process.env.VERIFY_BASE_URL || 'https://murmuration-cak42.sprites.app').replace(/\/$/, '');
const LIVE = process.argv.includes('--live');
const DOCS_DIR = path.join(ROOT, 'docs');
fs.mkdirSync(DOCS_DIR, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalize = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const GOLDEN_CASES = [
  {
    id: 'cardinal-multimodal',
    label: 'Northern cardinal, multimodal demo',
    expected: 'Northern cardinal',
    demo: true,
    question: 'I saw a bright red bird in my backyard with a pointed crest, a black mask around its face, and a thick orange-red bill. It was singing a clear, slurred whistle that sounded like cheer-cheer-cheer.',
  },
  {
    id: 'chickadee-text',
    label: 'Black-capped chickadee, text',
    expected: 'Black-capped chickadee',
    question: 'A tiny bird with a black cap and bib, white cheeks, and a clear two-note fee-bee whistle visited my feeder.',
  },
  {
    id: 'blue-jay-text',
    label: 'Blue jay, text',
    expected: 'Blue jay',
    question: 'A large crested blue bird with a white face and a black necklace across its chest landed in my oak tree, making a loud harsh jay-jay call.',
  },
  {
    id: 'chipping-sparrow-text',
    label: 'Chipping sparrow, text',
    expected: 'Chipping sparrow',
    question: 'A small brown bird with a white stripe over the eye and a chestnut cap was hopping on my lawn, giving a sharp chip call.',
  },
  {
    id: 'goldfinch-text',
    label: 'American goldfinch, text',
    expected: 'American goldfinch',
    question: 'A small bright yellow bird with black wings and a conical bill was feeding on thistle seeds, calling po-ta-to-chip in flight.',
  },
];

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function gitCommit() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

async function fetchJson(pathname, init = {}, timeoutMs = 180_000) {
  const response = await fetch(`${BASE}${pathname}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, ok: response.ok, body };
}

function scoreRun(run, testCase) {
  const answer = run.answer || {};
  const id = answer.identification;
  const predicted = id?.commonName || null;
  const correct = normalize(predicted) === normalize(testCase.expected);
  const points = answer.points || [];
  const citations = answer.citations || [];
  const citationIds = new Set(citations.map((citation) => citation.id));
  const citedPoints = points.filter((point) => (point.citationIds || []).some((citationId) => citationIds.has(citationId))).length;
  const citationCoverage = points.length ? citedPoints / points.length : 0;
  const identifiesSpeciesCitation = citations.some((citation) => normalize(String(citation.title || '').split(' (')[0]) === normalize(predicted));
  const traces = run.traces || [];
  const traceIds = new Set(traces.map((trace) => trace.id));
  const challengeTraces = traces.filter((trace) => trace.kind === 'challenge').length;
  const disagreements = answer.disagreements || [];
  const validDisagreements = disagreements.filter((item) => (item.traceIds || []).some((traceId) => traceIds.has(traceId)) && String(item.text || '').trim().length >= 20);
  const disagreementScore = clamp(
    (challengeTraces > 0 ? 0.4 : 0) +
    (disagreements.length > 0 ? 0.3 : 0) +
    (validDisagreements.length > 0 ? 0.3 : 0),
  );
  const agents = [...new Set(traces.map((trace) => trace.agent).filter((agent) => ['scout', 'skeptic', 'weaver'].includes(agent)))];
  const allAgents = ['scout', 'skeptic', 'weaver'].every((agent) => agents.includes(agent));
  const boxVerified = run.box?.verified === true;
  const passed = run.status === 'done' && correct && citationCoverage >= 0.75 && disagreementScore >= 0.6 && identifiesSpeciesCitation && boxVerified;
  return {
    id: testCase.id,
    label: testCase.label,
    expected: testCase.expected,
    predicted,
    correct,
    confidence: answer.confidence ?? null,
    citationCoverage,
    citedPoints,
    points: points.length,
    citations: citations.length,
    identifiesSpeciesCitation,
    disagreementScore,
    challengeTraces,
    disagreements: disagreements.length,
    validDisagreements: validDisagreements.length,
    traces: traces.length,
    agents,
    allAgents,
    alternatives: id?.alternatives?.length || 0,
    boxVerified,
    passed,
    seconds: run.elapsedSeconds ?? null,
    runId: run.id,
  };
}

async function runLiveCase(testCase) {
  const created = await fetchJson('/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: testCase.question, ...(testCase.demo ? { demo: true } : {}) }),
  }, 60_000);
  if (!created.ok || !created.body?.id) throw new Error(`Could not start ${testCase.id}: ${created.status} ${JSON.stringify(created.body).slice(0, 200)}`);
  const runId = created.body.id;
  const started = Date.now();
  let final = null;
  for (let i = 0; i < 80; i++) {
    await sleep(2500);
    const poll = await fetchJson(`/api/runs/${runId}`, {}, 30_000);
    if (['done', 'error'].includes(poll.body?.status)) {
      final = poll.body;
      break;
    }
  }
  if (!final) throw new Error(`Golden flight ${testCase.id} timed out`);
  return { ...final, elapsedSeconds: Math.round((Date.now() - started) / 1000) };
}

async function findExistingCase(testCase, existingRuns) {
  const matches = existingRuns
    .filter((run) => run.status === 'done' && run.answer && normalize(run.question) === normalize(testCase.question))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!matches.length) throw new Error(`No existing run matches ${testCase.id}. Run with --live first.`);
  const run = matches[0];
  const seconds = Math.max(1, Math.round((new Date(run.updatedAt).getTime() - new Date(run.createdAt).getTime()) / 1000));
  return { ...run, elapsedSeconds: seconds };
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function summarize(cases) {
  return {
    cases: cases.length,
    passed: cases.filter((item) => item.passed).length,
    accuracy: average(cases.map((item) => item.correct ? 1 : 0)),
    citationCoverage: average(cases.map((item) => item.citationCoverage)),
    disagreementScore: average(cases.map((item) => item.disagreementScore)),
    avgSeconds: average(cases.map((item) => item.seconds || 0)),
    maxSeconds: Math.max(...cases.map((item) => item.seconds || 0)),
    allAgentsCases: cases.filter((item) => item.allAgents).length,
    boxVerifiedCases: cases.filter((item) => item.boxVerified).length,
  };
}

function pct(value) {
  return `${Math.round(value * 100)}%`;
}

function writeReport(current, history) {
  const lines = [];
  lines.push('# Golden-flight evaluation');
  lines.push('');
  lines.push(`Generated **${current.at}** against ${current.baseUrl}. Commit \`${current.commit || 'working tree'}\`.`);
  lines.push('');
  lines.push('Five fixed birding cases are scored on identification, citation coverage, disagreement quality, Box verification, and latency. Run with `--live` to create fresh flights, or without it to score the latest existing runs that match the golden prompts.');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Metric | Result |');
  lines.push('| --- | ---: |');
  lines.push(`| Cases passed | ${current.summary.passed}/${current.summary.cases} |`);
  lines.push(`| Identification accuracy | ${pct(current.summary.accuracy)} |`);
  lines.push(`| Point citation coverage | ${pct(current.summary.citationCoverage)} |`);
  lines.push(`| Disagreement quality score | ${pct(current.summary.disagreementScore)} |`);
  lines.push(`| Average flight time | ${current.summary.avgSeconds.toFixed(1)}s |`);
  lines.push(`| Slowest flight | ${current.summary.maxSeconds}s |`);
  lines.push(`| Cases with all three agents | ${current.summary.allAgentsCases}/${current.summary.cases} |`);
  lines.push(`| Cases with Box archive verified | ${current.summary.boxVerifiedCases}/${current.summary.cases} |`);
  lines.push('');
  lines.push('## Cases');
  lines.push('');
  lines.push('| Case | Expected | Predicted | Correct | Citation coverage | Disagreement score | Traces | Agents | Alternatives | Box | Time |');
  lines.push('| --- | --- | --- | :---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |');
  for (const item of current.cases) {
    lines.push(`| ${item.label} | ${item.expected} | ${item.predicted || 'none'} | ${item.correct ? 'yes' : 'no'} | ${item.citedPoints}/${item.points} (${pct(item.citationCoverage)}) | ${pct(item.disagreementScore)} | ${item.traces} | ${item.agents.length}/3 | ${item.alternatives} | ${item.boxVerified ? 'verified' : 'missing'} | ${item.seconds}s |`);
  }
  lines.push('');
  lines.push('## Metric definitions');
  lines.push('');
  lines.push('- **Identification accuracy:** the identified common name matches the expected species.');
  lines.push('- **Point citation coverage:** share of answer points that cite at least one source present in the field note citations. A case passes at 75% or higher and must cite the identified species.');
  lines.push('- **Disagreement quality score:** 0.4 for at least one challenge trace in the flight, 0.3 for at least one disagreement kept in the field note, and 0.3 for a kept disagreement that references a real trace and has substantive text. A case passes at 60% or higher.');
  lines.push('- **Pass:** flight done, correct species, citation coverage at least 75%, species citation present, disagreement score at least 60%, and Box archive verified.');
  lines.push('- **Agents:** distinct Scout, Skeptic, and Weaver traces present in the flight.');
  lines.push('');
  lines.push('## History');
  lines.push('');
  lines.push('| Run at | Commit | Passed | Accuracy | Citation coverage | Disagreement | Avg time |');
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: |');
  for (const entry of history.runs.slice(-12).reverse()) {
    lines.push(`| ${entry.at} | \`${entry.commit || 'n/a'}\` | ${entry.summary.passed}/${entry.summary.cases} | ${pct(entry.summary.accuracy)} | ${pct(entry.summary.citationCoverage)} | ${pct(entry.summary.disagreementScore)} | ${entry.summary.avgSeconds.toFixed(1)}s |`);
  }
  lines.push('');
  lines.push('## Reproduce');
  lines.push('');
  lines.push('```bash');
  lines.push('node scripts/eval_flights.mjs --live');
  lines.push('node scripts/eval_flights.mjs');
  lines.push('```');
  lines.push('');
  fs.writeFileSync(path.join(DOCS_DIR, 'EVALS.md'), lines.join('\n'));
}

async function main() {
  const at = new Date().toISOString();
  const commit = gitCommit();
  let existingRuns = [];
  if (!LIVE) {
    const listed = await fetchJson('/api/runs', {}, 30_000);
    existingRuns = Array.isArray(listed.body) ? listed.body : [];
  }
  const cases = [];
  for (const testCase of GOLDEN_CASES) {
    process.stdout.write(`evaluating ${testCase.id}... `);
    const run = LIVE ? await runLiveCase(testCase) : await findExistingCase(testCase, existingRuns);
    const score = scoreRun(run, testCase);
    cases.push(score);
    console.log(`${score.correct ? 'PASS' : 'FAIL'} ${score.predicted || 'none'} citations=${score.citedPoints}/${score.points} disagreement=${pct(score.disagreementScore)} traces=${score.traces} time=${score.seconds}s`);
  }
  const summary = summarize(cases);
  const current = { at, commit, baseUrl: BASE, mode: LIVE ? 'live' : 'existing', summary, cases };
  fs.writeFileSync(path.join(DOCS_DIR, 'evals.json'), JSON.stringify(current, null, 2));
  const historyPath = path.join(DOCS_DIR, 'eval-history.json');
  let history = { runs: [] };
  try {
    history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    if (!Array.isArray(history.runs)) history = { runs: [] };
  } catch {
    history = { runs: [] };
  }
  history.runs.push({
    at,
    commit,
    mode: current.mode,
    summary,
    cases: cases.map((item) => ({
      id: item.id,
      correct: item.correct,
      predicted: item.predicted,
      citationCoverage: item.citationCoverage,
      disagreementScore: item.disagreementScore,
      seconds: item.seconds,
      traces: item.traces,
      passed: item.passed,
    })),
  });
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
  writeReport(current, history);
  console.log(`\nGolden flights: ${summary.passed}/${summary.cases} passed, accuracy=${pct(summary.accuracy)}, citationCoverage=${pct(summary.citationCoverage)}, disagreement=${pct(summary.disagreementScore)}, avg=${summary.avgSeconds.toFixed(1)}s. Wrote docs/EVALS.md, docs/evals.json, docs/eval-history.json`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
