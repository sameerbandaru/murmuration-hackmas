import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  Database,
  ExternalLink,
  GitBranch,
  Loader2,
  Plus,
  Radio,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgentId,
  Answer,
  MemoryHit,
  Run,
  RunStats,
  Source,
  Trace,
} from '../shared/types.js';
import { AGENTS } from '../shared/types.js';
import { BirdMark, FlockCanvas } from './FlockCanvas.js';

interface Health {
  ok: boolean;
  pinecone: 'connector' | 'api-key' | 'none';
  index: string;
  namespace: string;
  model: string;
  sprite: string | null;
}

const STATUS_COPY: Record<Run['status'], string> = {
  queued: 'Waking the Sprite',
  gathering: 'Reading the sources',
  recalling: 'Searching earlier flights',
  flocking: 'Three agents are investigating',
  'cross-examining': 'The flock is challenging itself',
  synthesizing: 'Reranking and writing the field note',
  done: 'The flock has landed',
  error: 'The flight hit turbulence',
};

const isActive = (run: Run | null) => !!run && !['done', 'error'].includes(run.status);

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function AgentBadge({ agent }: { agent: Trace['agent'] }) {
  if (agent === 'system') {
    return <span className="agent-badge system"><Sparkles size={12} /> Flock</span>;
  }
  const profile = AGENTS[agent];
  return (
    <span className="agent-badge" style={{ '--agent-color': profile.color } as React.CSSProperties}>
      <i /> {profile.name}
    </span>
  );
}

function TraceCard({ trace, sources }: { trace: Trace; sources: Source[] }) {
  const cited = trace.sourceIds
    .map((id) => sources.find((source) => source.id === id))
    .filter(Boolean) as Source[];
  return (
    <article className={`trace-card ${trace.kind}`}>
      <div className="trace-meta">
        <AgentBadge agent={trace.agent} />
        <span className="trace-kind">{trace.kind}</span>
        <span className="trace-confidence">{Math.round(trace.confidence * 100)}% confidence</span>
        <time>{formatTime(trace.createdAt)}</time>
      </div>
      <h3>{trace.title}</h3>
      <p>{trace.text}</p>
      {(cited.length > 0 || trace.semanticRank || trace.lexicalRank) && (
        <div className="trace-footer">
          <div className="trace-sources">
            {cited.map((source) => source.url ? (
              <a key={source.id} href={source.url} target="_blank" rel="noreferrer">
                {source.title} <ExternalLink size={11} />
              </a>
            ) : <span key={source.id}>{source.title}</span>)}
          </div>
          {(trace.semanticRank || trace.lexicalRank) && (
            <span className="rank-chip">semantic #{trace.semanticRank ?? '—'} · lexical #{trace.lexicalRank ?? '—'}</span>
          )}
        </div>
      )}
    </article>
  );
}

function AnswerPanel({ run }: { run: Run }) {
  if (run.status === 'error') {
    return (
      <div className="answer-empty error">
        <AlertTriangle size={28} />
        <h2>Flight interrupted</h2>
        <p>{run.error || 'Something went wrong.'}</p>
      </div>
    );
  }
  if (!run.answer) {
    return (
      <div className="answer-empty">
        <div className="radar"><Radio size={26} /></div>
        <h2>{STATUS_COPY[run.status]}</h2>
        <p>The answer will appear here with citations, confidence, and any unresolved disagreement.</p>
        <div className="progress-track"><i style={{ width: `${Math.min(92, 12 + run.traces.length * 7)}%` }} /></div>
      </div>
    );
  }

  const answer: Answer = run.answer;
  return (
    <div className="answer">
      <div className="answer-heading">
        <span className="eyebrow"><Check size={13} /> Field note complete</span>
        <span className="confidence-label">{Math.round(answer.confidence * 100)}% confidence</span>
      </div>
      <p className="answer-summary">{answer.summary}</p>
      <div className="confidence-track"><i style={{ width: `${answer.confidence * 100}%` }} /></div>

      <div className="answer-points">
        {answer.points.map((point, index) => (
          <div className="answer-point" key={index}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <p>{point.text}</p>
          </div>
        ))}
      </div>

      {answer.disagreements.length > 0 && (
        <div className="dissent">
          <h3><GitBranch size={15} /> Kept disagreement</h3>
          {answer.disagreements.map((item, index) => <p key={index}>{item.text}</p>)}
        </div>
      )}

      {answer.memoryNote && (
        <div className="memory-note"><Brain size={16} /><p>{answer.memoryNote}</p></div>
      )}

      {answer.citations.length > 0 && (
        <div className="citations">
          <h3>Sources in this note</h3>
          {answer.citations.map((citation) => (
            <div className="citation" key={citation.id}>
              <BookOpen size={14} />
              {citation.url ? (
                <a href={citation.url} target="_blank" rel="noreferrer">{citation.title}<ExternalLink size={11} /></a>
              ) : <span>{citation.title}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [run, setRun] = useState<Run | null>(null);
  const [question, setQuestion] = useState('');
  const [urls, setUrls] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'log' | 'memory'>('log');
  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryHits, setMemoryHits] = useState<MemoryHit[]>([]);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [thisRunOnly, setThisRunOnly] = useState(false);
  const [demo, setDemo] = useState<{ question: string; sources: Source[] } | null>(null);
  const events = useRef<EventSource | null>(null);

  useEffect(() => {
    fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => null);
    fetch('/api/runs').then((r) => r.json()).then(setRuns).catch(() => []);
    fetch('/api/demo').then((r) => r.json()).then(setDemo).catch(() => null);
    return () => events.current?.close();
  }, []);

  useEffect(() => {
    if (!isActive(run)) return;
    const timer = setInterval(async () => {
      const response = await fetch(`/api/runs/${run!.id}`);
      if (response.ok) {
        const fresh = await response.json() as Run;
        setRun(fresh);
        if (!isActive(fresh)) {
          setRuns((items) => items.map((item) => item.id === fresh.id ? fresh : item));
        }
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [run?.id, run?.status]);

  const connect = (id: string) => {
    events.current?.close();
    const source = new EventSource(`/api/runs/${id}/events`);
    events.current = source;
    source.addEventListener('snapshot', (event) => setRun(JSON.parse((event as MessageEvent).data)));
    source.addEventListener('status', (event) => {
      const payload = JSON.parse((event as MessageEvent).data);
      setRun((current) => current ? { ...current, status: payload.status, stats: payload.stats || current.stats, error: payload.status === 'error' ? payload.message : current.error } : current);
    });
    source.addEventListener('trace', (event) => {
      const trace = JSON.parse((event as MessageEvent).data) as Trace;
      setRun((current) => current && !current.traces.some((item) => item.id === trace.id)
        ? { ...current, traces: [...current.traces, trace] }
        : current);
    });
    source.addEventListener('stats', (event) => {
      const stats = JSON.parse((event as MessageEvent).data) as RunStats;
      setRun((current) => current ? { ...current, stats } : current);
    });
    source.addEventListener('answer', (event) => {
      const answer = JSON.parse((event as MessageEvent).data) as Answer;
      setRun((current) => current ? { ...current, answer } : current);
    });
  };

  const loadRun = async (id: string) => {
    const response = await fetch(`/api/runs/${id}`);
    if (!response.ok) return;
    const fresh = await response.json() as Run;
    setRun(fresh);
    setTab('log');
    setMemoryHits([]);
    connect(id);
  };

  const startRun = async (useDemo = false) => {
    const actualQuestion = useDemo ? demo?.question : question.trim();
    if (!actualQuestion || busy) return;
    setBusy(true);
    try {
      const body = useDemo
        ? { question: actualQuestion, demo: true }
        : {
            question: actualQuestion,
            urls: urls.split('\n').map((url) => url.trim()).filter(Boolean),
            notes: noteText.trim() ? [{ title: noteTitle.trim() || 'My note', text: noteText.trim() }] : [],
          };
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
      const created = await response.json() as Run;
      setRun(created);
      setRuns((items) => [created, ...items]);
      setTab('log');
      setMemoryHits([]);
      connect(created.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not start the flight');
    } finally {
      setBusy(false);
    }
  };

  const searchMemory = async () => {
    if (!memoryQuery.trim() || !run) return;
    setMemoryBusy(true);
    try {
      const response = await fetch('/api/memory/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: memoryQuery, runId: thisRunOnly ? run.id : undefined }),
      });
      const data = await response.json();
      setMemoryHits(data.hits || []);
    } finally {
      setMemoryBusy(false);
    }
  };

  const newFlight = () => {
    events.current?.close();
    setRun(null);
    setMemoryHits([]);
    setTab('log');
  };

  const agentCounts = useMemo(() => {
    const counts: Record<string, number> = { scout: 0, skeptic: 0, weaver: 0 };
    for (const trace of run?.traces || []) {
      if (trace.agent in counts) counts[trace.agent]++;
    }
    return counts;
  }, [run?.traces]);

  const pineconeLabel = health?.pinecone === 'connector'
    ? 'Pinecone connector'
    : health?.pinecone === 'api-key'
      ? 'Pinecone API'
      : 'Pinecone not connected';

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={newFlight}>
          <BirdMark size={27} />
          <span>MURMURATION</span>
          <small>personal agent · flock memory</small>
        </button>
        <div className="topbar-right">
          {runs.length > 0 && (
            <select
              aria-label="Previous flights"
              value={run?.id || ''}
              onChange={(event) => event.target.value ? loadRun(event.target.value) : newFlight()}
            >
              <option value="">Previous flights</option>
              {runs.map((item) => <option key={item.id} value={item.id}>{item.question.slice(0, 52)}</option>)}
            </select>
          )}
          <span className={`connection ${health?.pinecone || 'none'}`}>
            <i /> {pineconeLabel}
          </span>
          {run && <button className="new-flight" onClick={newFlight}><Plus size={15} /> New flight</button>}
        </div>
      </header>

      {!run ? (
        <main className="landing">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14} /> Fly.io Hackmas · Pinecone edition</div>
            <h1>Don’t ask one agent.<br /><em>Release a flock.</em></h1>
            <p className="hero-lede">
              Murmuration sends three investigators into your sources, lets them challenge each other,
              and remembers every useful trace in Pinecone. You get an answer with citations—and the dissent.
            </p>

            <div className="question-box">
              <label htmlFor="question">What should the flock investigate?</label>
              <textarea
                id="question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask something worth investigating…"
                rows={3}
              />
              <div className="source-row">
                <input
                  value={urls}
                  onChange={(event) => setUrls(event.target.value)}
                  placeholder="Source URLs, one per line (optional)"
                  aria-label="Source URLs"
                />
                <button className="note-toggle" onClick={() => setShowNote((value) => !value)}>
                  {showNote ? <X size={15} /> : <Plus size={15} />} Personal note
                </button>
              </div>
              {showNote && (
                <div className="note-fields">
                  <input value={noteTitle} onChange={(event) => setNoteTitle(event.target.value)} placeholder="Note title" />
                  <textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="Paste a note, journal entry, or context the flock should remember…" rows={4} />
                </div>
              )}
              <div className="launch-row">
                <button className="primary" disabled={!question.trim() || busy} onClick={() => startRun(false)}>
                  {busy ? <Loader2 className="spin" size={18} /> : <Zap size={18} />}
                  Release the flock <ArrowRight size={17} />
                </button>
                <span>3 agents · 2 rounds · 1 shared memory</span>
              </div>
            </div>

            {runs.length > 0 && (
              <div className="recent">
                <span>Recent flights</span>
                {runs.slice(0, 3).map((item) => (
                  <button key={item.id} onClick={() => loadRun(item.id)}>
                    <i className={item.status} /> {item.question.slice(0, 62)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="hero-visual">
            <FlockCanvas active={false} traceCount={0} done={false} />
            <div className="visual-caption">
              <span>Local rules. Shared memory. Collective intelligence.</span>
              <div><i style={{ background: '#d7ff64' }} /> Scout <i style={{ background: '#ff8a66' }} /> Skeptic <i style={{ background: '#80cfff' }} /> Weaver</div>
            </div>
            {demo && (
              <div className="demo-card">
                <span className="eyebrow">Try the signature flight</span>
                <h2>{demo.question}</h2>
                <p>{demo.sources.length} sources · field notes, starling behaviour, boids, and Pinecone hybrid search</p>
                <button onClick={() => startRun(true)} disabled={busy}>
                  Fly the demo <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </main>
      ) : (
        <main className="workspace">
          <section className="run-heading">
            <div>
              <span className={`run-status ${run.status}`}><i /> {STATUS_COPY[run.status]}</span>
              <h1>{run.question}</h1>
            </div>
            <div className="run-stats">
              <span><Database size={14} /> {run.stats.pineconeWrites} writes</span>
              <span><Search size={14} /> {run.stats.pineconeReads} reads</span>
              <span><Brain size={14} /> {run.stats.recalledMemories} recalled</span>
            </div>
          </section>

          <section className="flight-deck">
            <FlockCanvas active={isActive(run)} traceCount={run.traces.length} done={run.status === 'done'} />
            <div className="agent-grid">
              {(Object.keys(AGENTS) as AgentId[]).map((agent) => {
                const profile = AGENTS[agent];
                return (
                  <div className="agent-card" key={agent} style={{ '--agent-color': profile.color } as React.CSSProperties}>
                    <div><i /><strong>{profile.name}</strong><span>{agentCounts[agent]} traces</span></div>
                    <p>{profile.role}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="content-grid">
            <section className="panel trace-panel">
              <div className="panel-tabs">
                <button className={tab === 'log' ? 'active' : ''} onClick={() => setTab('log')}>
                  <Radio size={14} /> Flight log <em>{run.traces.length}</em>
                </button>
                <button className={tab === 'memory' ? 'active' : ''} onClick={() => setTab('memory')}>
                  <Database size={14} /> Pinecone memory
                </button>
              </div>

              {tab === 'log' ? (
                <div className="trace-list">
                  {run.traces.length === 0 && (
                    <div className="empty-log"><Loader2 className="spin" size={20} /> Waiting for the first traces…</div>
                  )}
                  {[...run.traces].reverse().map((trace) => <TraceCard key={trace.id} trace={trace} sources={run.sources} />)}
                </div>
              ) : (
                <div className="memory-explorer">
                  <p className="memory-explainer">
                    Query the same shared memory the agents use. Results fuse <strong>semantic embeddings</strong> and <strong>BM25 full-text</strong> rankings with RRF.
                  </p>
                  <div className="memory-search">
                    <Search size={16} />
                    <input
                      value={memoryQuery}
                      onChange={(event) => setMemoryQuery(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && searchMemory()}
                      placeholder="Search every trace the flock has written…"
                    />
                    <button onClick={searchMemory} disabled={memoryBusy || !memoryQuery.trim()}>
                      {memoryBusy ? <Loader2 className="spin" size={15} /> : 'Search'}
                    </button>
                  </div>
                  <label className="run-filter">
                    <input type="checkbox" checked={thisRunOnly} onChange={(event) => setThisRunOnly(event.target.checked)} />
                    Only this flight
                  </label>
                  <div className="memory-results">
                    {memoryHits.map((hit) => (
                      <article className="memory-hit" key={hit.id}>
                        <div className="hit-score">
                          <strong>{hit.score?.toFixed(4) ?? '—'}</strong>
                          <span>fused score</span>
                        </div>
                        <div>
                          <h3>{String(hit.fields.title || hit.id)}</h3>
                          <p>{String(hit.fields.body || hit.fields.text || '').slice(0, 260)}</p>
                          <div className="hit-ranks">
                            <span>semantic <b>#{hit.semanticRank ?? '—'}</b></span>
                            <span>lexical <b>#{hit.lexicalRank ?? '—'}</b></span>
                            <span>{String(hit.fields.agent || 'memory')}</span>
                          </div>
                        </div>
                      </article>
                    ))}
                    {!memoryHits.length && !memoryBusy && (
                      <div className="memory-empty"><Database size={24} /><p>Search Pinecone to inspect the flock’s long-term memory.</p></div>
                    )}
                  </div>
                </div>
              )}
            </section>

            <aside className="panel answer-panel">
              <AnswerPanel run={run} />
            </aside>
          </div>
        </main>
      )}

      <footer>
        <span>Built during Fly.io Hackmas · Runs on a Sprite</span>
        <span>Pinecone Documents API · hosted embeddings · hybrid RRF · reranking</span>
      </footer>
    </div>
  );
}