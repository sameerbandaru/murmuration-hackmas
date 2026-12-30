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
  Link2,
  Loader2,
  Mic,
  Plus,
  Radio,
  Search,
  Sparkles,
  Square,
  Upload,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  AgentId,
  Answer,
  BirdCandidate,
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
  birdsIndex?: string;
  fieldIndex?: string;
  gemini?: boolean;
  deepgram?: boolean;
  box?: boolean;
  workos?: boolean;
  corpusSpecies?: number;
}

interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

interface ProofData {
  ok: boolean;
  generatedAt: string;
  runtime: {
    sprite: string | null;
    node: string;
    model: string;
    altModel: string;
    memoryIndex: string;
    memoryNamespace: string;
    birdsIndex: string;
    fieldIndex: string;
  };
  connectors: Record<string, boolean>;
  rawKeysInEnv: string[];
  zeroRawKeys: boolean;
  corpus: { species: number; speciesDocs: number; audioClips: number; photos: number };
  retrieval: { signals: string[]; fusion: string };
  voiceSprite?: { configured: boolean; url?: string; ok?: boolean; role?: string; sprite?: string };
}

interface DemoInfo {
  question: string;
  audioUrl?: string;
  imageUrl?: string;
  speciesCount?: number;
  sources?: Source[];
}

interface YardSighting {
  runId: string;
  commonName: string;
  scientificName: string;
  createdAt: string;
  confidence: number;
  image?: string;
}

interface YardSpecies {
  commonName: string;
  scientificName: string;
  image?: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  firstRunId: string;
  latestRunId: string;
  bestConfidence: number;
}

interface YardSummary {
  scope: 'personal' | 'shared';
  observerName?: string;
  speciesCount: number;
  sightings: number;
  species: YardSpecies[];
  timeline: YardSighting[];
}

interface WatchlistState {
  scope: 'personal' | 'shared';
  observerName?: string;
  keys: string[];
  targets: Array<{ key: string; name: string; sci: string; image?: string }>;
  available: Array<{ key: string; name: string }>;
}

const STATUS_COPY: Record<Run['status'], string> = {
  queued: 'Waking the Sprite',
  gathering: 'Searching the Pinecone field guide',
  recalling: 'Checking your past yard sightings',
  flocking: 'Three agents are weighing the evidence',
  'cross-examining': 'The flock is challenging its own ID',
  synthesizing: 'Reranking traces and writing the field note',
  archiving: 'Field note ready, archiving to Box',
  done: 'The flock has landed',
  error: 'The flight hit turbulence',
};

const isActive = (run: Run | null) => !!run && !['done', 'error'].includes(run.status);

const PRESETS = [
  {
    label: 'Northern cardinal',
    text: "I saw a bright red bird in my backyard with a pointed crest, a black mask around its face, and a thick orange-red bill. It was singing a clear, slurred whistle that sounded like 'cheer-cheer-cheer'.",
  },
  {
    label: 'Black-capped chickadee',
    text: 'A tiny bird with a black cap and bib, white cheeks, and a clear two-note fee-bee whistle visited my feeder.',
  },
  {
    label: 'Blue jay',
    text: 'A large crested blue bird with a white face and a black necklace across its chest landed in my oak tree, making a loud harsh jay-jay call.',
  },
  {
    label: 'Chipping sparrow',
    text: 'A small brown bird with a white stripe over the eye and a chestnut cap was hopping on my lawn, giving a sharp chip call.',
  },
  {
    label: 'American goldfinch',
    text: 'A small bright yellow bird with black wings and a conical bill was feeding on thistle seeds, calling po-ta-to-chip in flight.',
  },
];

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function ordinal(value: number): string {
  const rem = value % 100;
  if (rem >= 11 && rem <= 13) return `${value}th`;
  if (value % 10 === 1) return `${value}st`;
  if (value % 10 === 2) return `${value}nd`;
  if (value % 10 === 3) return `${value}rd`;
  return `${value}th`;
}

function fileToBase64(blob: Blob): Promise<{ base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      resolve({ base64, mime: blob.type || 'audio/webm' });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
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

function RankChips({ candidate }: { candidate: BirdCandidate }) {
  const r = candidate.ranks || {};
  const chips: Array<[string, number | null | undefined]> = [
    ['rerank', r.rerank],
    ['hosted semantic', r.semantic],
    ['BM25', r.lexical],
    ['Gemini text', r.gemini],
    ['audio vector', r.audio],
    ['photo vector', r.image],
  ];
  return (
    <div className="hit-ranks">
      {chips.filter(([, rank]) => typeof rank === 'number').map(([label, rank]) => (
        <span key={label}>{label} <b>#{rank}</b></span>
      ))}
    </div>
  );
}

function AnswerPanel({ run, autoSpeak = false, yard }: { run: Run; autoSpeak?: boolean; yard: YardSummary | null }) {
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const spokenRef = useRef(false);
  const [radioBusy, setRadioBusy] = useState(false);
  const [radioSegments, setRadioSegments] = useState<Array<{ speaker: string; role?: string; voice?: string; text: string; mime: string; audioBase64: string }>>([]);
  const [radioIndex, setRadioIndex] = useState(-1);
  const radioRef = useRef<HTMLAudioElement | null>(null);
  const [followUp, setFollowUp] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [followUpRecording, setFollowUpRecording] = useState(false);
  const [followUpAnswer, setFollowUpAnswer] = useState<{ question: string; answer: string; audioBase64?: string | null; mime?: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const followUpRecorder = useRef<MediaRecorder | null>(null);
  const followUpChunks = useRef<Blob[]>([]);
  const followUpAudio = useRef<HTMLAudioElement | null>(null);

  const speak = async () => {
    if (!run.answer || speaking) return;
    setSpeaking(true);
    try {
      const response = await fetch('/api/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `${run.answer.identification ? run.answer.identification.commonName + '. ' : ''}${run.answer.summary}` }),
      });
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { setSpeaking(false); URL.revokeObjectURL(url); };
      await audio.play();
    } catch (error) {
      console.error(error);
      setSpeaking(false);
    }
  };

  useEffect(() => {
    if (autoSpeak && run.answer && !spokenRef.current) {
      spokenRef.current = true;
      void speak();
    }
  }, [autoSpeak, run.answer]);

  useEffect(() => {
    radioRef.current?.pause();
    setRadioSegments([]);
    setRadioIndex(-1);
    followUpAudio.current?.pause();
    setFollowUpAnswer(null);
    setFollowUp('');
    setFollowUpRecording(false);
    setLinkCopied(false);
  }, [run.id]);

  const copyShareLink = async () => {
    const url = `${window.location.origin}/f/${run.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      window.prompt('Copy this field note link', url);
    }
  };

  const playFollowUpAudio = (data: { audioBase64?: string | null; mime?: string }) => {
    if (!data.audioBase64) return;
    followUpAudio.current?.pause();
    const audio = new Audio(`data:${data.mime || 'audio/mpeg'};base64,${data.audioBase64}`);
    followUpAudio.current = audio;
    void audio.play().catch(() => null);
  };

  const askFollowUp = async (payload: { question?: string; audioBase64?: string; audioMime?: string }) => {
    if (followUpBusy) return;
    setFollowUpBusy(true);
    try {
      const response = await fetch(`/api/runs/${run.id}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Follow-up failed');
      setFollowUpAnswer({ question: data.question, answer: data.answer, audioBase64: data.audioBase64, mime: data.mime });
      setFollowUp('');
      playFollowUpAudio(data);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Follow-up failed');
    } finally {
      setFollowUpBusy(false);
    }
  };

  const toggleFollowUpRecording = async () => {
    if (followUpRecording) {
      followUpRecorder.current?.stop();
      setFollowUpRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      followUpChunks.current = [];
      mr.ondataavailable = (event) => { if (event.data.size) followUpChunks.current.push(event.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(followUpChunks.current, { type: mr.mimeType || 'audio/webm' });
        try {
          const { base64, mime } = await fileToBase64(blob);
          await askFollowUp({ audioBase64: base64, audioMime: mime });
        } catch {
          alert('Could not read that voice question.');
        }
      };
      followUpRecorder.current = mr;
      mr.start();
      setFollowUpRecording(true);
    } catch {
      alert('Microphone access is needed for a voice follow-up.');
    }
  };

  const playRadio = async () => {
    if (radioBusy) return;
    if (radioIndex >= 0) {
      radioRef.current?.pause();
      setRadioIndex(-1);
      return;
    }
    setRadioBusy(true);
    try {
      let segments = radioSegments;
      if (!segments.length) {
        const response = await fetch(`/api/runs/${run.id}/radio`, { method: 'POST' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Flock radio failed');
        segments = data.segments || [];
        setRadioSegments(segments);
      }
      audioRef.current?.pause();
      let index = 0;
      const playNext = () => {
        if (index >= segments.length) { setRadioIndex(-1); return; }
        const current = index;
        setRadioIndex(current);
        const audio = new Audio(`data:${segments[current].mime || 'audio/mpeg'};base64,${segments[current].audioBase64}`);
        radioRef.current = audio;
        audio.onended = () => { index += 1; playNext(); };
        audio.onerror = () => setRadioIndex(-1);
        audio.play().catch(() => setRadioIndex(-1));
      };
      playNext();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Flock radio failed');
    } finally {
      setRadioBusy(false);
    }
  };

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
        <p>The field note will appear here with a species card, citations, confidence, and any unresolved disagreement.</p>
        <div className="progress-track"><i style={{ width: `${Math.min(92, 12 + run.traces.length * 7)}%` }} /></div>
      </div>
    );
  }

  const answer: Answer = run.answer;
  const id = answer.identification;
  const primaryAudio = id?.audio?.[0];
  const yardLabel = yard?.scope === 'personal' ? 'your yard' : 'the shared yard';
  const earlierSightings = id && yard
    ? yard.timeline
      .filter((item) => item.commonName.toLowerCase() === id.commonName.toLowerCase() && item.createdAt <= run.createdAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];
  const novelty = earlierSightings.length
    ? { count: earlierSightings.length, firstSeen: earlierSightings[0].createdAt }
    : null;

  return (
    <div className="answer">
      <div className="answer-heading">
        <span className="eyebrow"><Check size={13} /> Field note complete</span>
        <span className="confidence-label">{Math.round(answer.confidence * 100)}% confidence</span>
      </div>

      {id && (
        <div className="species-card">
          {id.image && <img src={id.image} alt={id.commonName} />}
          <div className="species-card-body">
            <span className="species-kicker">Most likely identification</span>
            <h2>{id.commonName}</h2>
            <em>{id.scientificName}</em>
            {novelty && (
              <span className={`yard-novelty ${novelty.count === 1 ? 'new' : ''}`}>
                <i /> {novelty.count === 1 ? `New to ${yardLabel}` : `${ordinal(novelty.count)} sighting in ${yardLabel}`} · first seen {formatDate(novelty.firstSeen)}
              </span>
            )}
            {answer.watchlistHit && (
              <span className="yard-novelty watchlist-hit">
                <i /> Watchlist target spotted · {answer.watchlistHit}
              </span>
            )}
            {primaryAudio && (
              <div className="species-audio">
                <audio controls src={primaryAudio.url} preload="none" />
                <small>
                  {primaryAudio.credit ? `Recording: ${primaryAudio.credit}` : 'Field recording'}
                  {primaryAudio.license ? ` · ${primaryAudio.license}` : ''}
                  {primaryAudio.pageUrl ? <> · <a href={primaryAudio.pageUrl} target="_blank" rel="noreferrer">source</a></> : null}
                </small>
              </div>
            )}
            <div className="species-links">
              {id.wikipediaUrl && <a href={id.wikipediaUrl} target="_blank" rel="noreferrer">Wikipedia <ExternalLink size={11} /></a>}
              <button className="speak-button" onClick={speak} disabled={speaking}>
                {speaking ? <Loader2 className="spin" size={13} /> : <Volume2 size={13} />} Hear field note
              </button>
              <button className="speak-button" onClick={playRadio} disabled={radioBusy}>
                {radioBusy ? <Loader2 className="spin" size={13} /> : <Radio size={13} />} {radioIndex >= 0 ? 'Stop flock debate' : 'Hear the flock debate'}
              </button>
              <button className="speak-button" onClick={copyShareLink} title="Copy a shareable link to this field note">
                <Link2 size={13} /> {linkCopied ? 'Link copied' : 'Copy link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {radioSegments.length > 0 && (
        <div className="radio-script">
          <span className="eyebrow"><Radio size={12} /> Flock radio · four Deepgram voices from the voice Sprite</span>
          {radioSegments.map((segment, index) => (
            <div className={`radio-line ${index === radioIndex ? 'active' : ''}`} key={index}>
              <div><strong>{segment.speaker}</strong>{segment.role && <span>{segment.role}</span>}</div>
              <p>{segment.text}</p>
            </div>
          ))}
        </div>
      )}

      <p className="answer-summary">{answer.summary}</p>
      <div className="confidence-track"><i style={{ width: `${answer.confidence * 100}%` }} /></div>

      <div className="follow-up">
        <div className="follow-up-head">
          <h3><Mic size={14} /> Ask the flock a follow-up</h3>
          <span>Type a question or ask by voice. Deepgram hears it and speaks the answer.</span>
        </div>
        <div className="follow-up-row">
          <button
            className={`follow-up-mic ${followUpRecording ? 'recording' : ''}`}
            onClick={toggleFollowUpRecording}
            disabled={followUpBusy}
            title="Ask your follow-up out loud"
          >
            {followUpBusy ? <Loader2 className="spin" size={15} /> : followUpRecording ? <Square size={15} /> : <Mic size={15} />}
            {followUpRecording ? 'Stop and ask' : 'Ask by voice'}
          </button>
          <input
            aria-label="Ask the flock a follow-up question"
            value={followUp}
            onChange={(event) => setFollowUp(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && followUp.trim() && askFollowUp({ question: followUp.trim() })}
            placeholder="e.g. How is this different from a cedar waxwing?"
            disabled={followUpBusy}
          />
          <button className="follow-up-send" onClick={() => followUp.trim() && askFollowUp({ question: followUp.trim() })} disabled={followUpBusy || !followUp.trim()}>
            {followUpBusy ? <Loader2 className="spin" size={14} /> : 'Ask'}
          </button>
        </div>
        {followUpAnswer && (
          <div className="follow-up-answer">
            <div className="follow-up-q"><span>You asked</span><p>{followUpAnswer.question}</p></div>
            <div className="follow-up-a">
              <span><Volume2 size={12} /> Flock answer</span>
              <p>{followUpAnswer.answer}</p>
              {followUpAnswer.audioBase64 && (
                <button onClick={() => playFollowUpAudio(followUpAnswer)}><Volume2 size={12} /> Replay</button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="answer-points">
        {answer.points.map((point, index) => (
          <div className="answer-point" key={index}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <p>{point.text}</p>
          </div>
        ))}
      </div>

      {id && id.alternatives.length > 0 && (
        <div className="alternatives">
          <h3>Also considered</h3>
          {id.alternatives.map((alt, index) => (
            <div className="alternative" key={index}>
              {alt.image && <img src={alt.image} alt={alt.commonName} />}
              <div>
                <strong>{alt.commonName}</strong>
                <p>{alt.reason}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {answer.disagreements.length > 0 && (
        <div className="dissent">
          <h3><GitBranch size={15} /> Kept disagreement</h3>
          {answer.disagreements.map((item, index) => <p key={index}>{item.text}</p>)}
        </div>
      )}

      {answer.memoryNote && (
        <div className="memory-note"><Brain size={16} /><p>{answer.memoryNote}</p></div>
      )}

      {run.status === 'archiving' && (
        <div className="archiving-note">
          <Loader2 className="spin" size={14} />
          <span>Field note ready. Archiving the note, photo, and recording to Box…</span>
        </div>
      )}

      {run.box && (
        <div className="box-archive">
          <h3><Upload size={14} /> Archived to Box</h3>
          {run.box.verified && (
            <span className="verified-badge" title={run.box.noteSha256 ? `SHA-256 ${run.box.noteSha256}` : undefined}>
              <Check size={11} /> Verified in Box{run.box.noteSha256 ? ` · sha256 ${run.box.noteSha256.slice(0, 12)}…` : ''}
            </span>
          )}
          <a href={run.box.folderUrl} target="_blank" rel="noreferrer" className="box-folder">
            {run.box.folderName} <ExternalLink size={11} />
          </a>
          <div className="box-files">
            {run.box.files.map((file) => (
              <a key={file.id} href={file.url} target="_blank" rel="noreferrer">
                {file.verified ? '✓ ' : ''}{file.type === 'note' ? 'Field note' : file.type === 'photo' ? 'Photo' : 'Recording'} · {file.name} <ExternalLink size={10} />
              </a>
            ))}
          </div>
        </div>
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
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState<string | null>(null);
  const [audioName, setAudioName] = useState('');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string | null>(null);
  const [imageName, setImageName] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'log' | 'memory' | 'journal' | 'proof'>('log');
  const [journal, setJournal] = useState<{ folderName?: string; folderUrl?: string; entries: Array<{ id: string; name: string; kind: string; createdAt: string; size: number; url: string }> } | null>(null);
  const [journalBusy, setJournalBusy] = useState(false);
  const [proof, setProof] = useState<ProofData | null>(null);
  const [proofBusy, setProofBusy] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryHits, setMemoryHits] = useState<MemoryHit[]>([]);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [thisRunOnly, setThisRunOnly] = useState(false);
  const [guideQuery, setGuideQuery] = useState('');
  const [guideHits, setGuideHits] = useState<BirdCandidate[]>([]);
  const [guideBusy, setGuideBusy] = useState(false);
  const [demo, setDemo] = useState<DemoInfo | null>(null);
  const [briefing, setBriefing] = useState<{
    text: string;
    audioBase64?: string;
    mime?: string;
    date?: string;
    almanac?: {
      speciesCount: number;
      sightings: number;
      firstSightings: Array<{ commonName: string; firstSeen: string; count: number }>;
      repeatVisitors: Array<{ commonName: string; count: number; lastSeen: string }>;
      watchlistTargets: string[];
      watchlistHits: Array<{ commonName: string; date: string }>;
    };
    sources?: { boxNotes: number; memories: number; species?: number; sightings?: number };
  } | null>(null);
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [sweater, setSweater] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [yard, setYard] = useState<YardSummary | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistState | null>(null);
  const [watchlistPick, setWatchlistPick] = useState('');
  const [watchlistBusy, setWatchlistBusy] = useState(false);
  const events = useRef<EventSource | null>(null);
  const briefingAudio = useRef<HTMLAudioElement | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const photoInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('auth_error');
    if (error) {
      setAuthError(error);
      params.delete('auth_error');
      const next = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${next ? `?${next}` : ''}`);
    }
    try { setSweater(window.localStorage.getItem('murmuration-sweater') === '1'); } catch { /* storage may be unavailable */ }
    fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => null);
    fetch('/api/runs').then((r) => r.json()).then(setRuns).catch(() => []);
    fetch('/api/demo').then((r) => r.json()).then(setDemo).catch(() => null);
    fetch('/api/auth/me').then((r) => r.json()).then((data) => {
      setAuthConfigured(!!data.configured);
      setAuthUser(data.user || null);
    }).catch(() => null);
    const shareMatch = window.location.pathname.match(/^\/f\/(run_[A-Za-z0-9_-]+)$/);
    if (shareMatch) {
      const sharedId = shareMatch[1];
      fetch(`/api/runs/${sharedId}`)
        .then((response) => response.ok ? response.json() : null)
        .then((fresh) => {
          if (fresh) {
            setRun(fresh as Run);
            connect(sharedId);
          } else {
            window.history.replaceState({}, '', '/');
          }
        })
        .catch(() => window.history.replaceState({}, '', '/'));
    }
    return () => events.current?.close();
  }, []);

  const doneRunId = run?.status === 'done' ? run.id : '';
  useEffect(() => {
    fetch('/api/yard')
      .then((response) => response.ok ? response.json() : null)
      .then(setYard)
      .catch(() => null);
  }, [authUser?.id, doneRunId]);

  useEffect(() => {
    fetch('/api/watchlist')
      .then((response) => response.ok ? response.json() : null)
      .then((data: WatchlistState | null) => {
        setWatchlist(data);
        if (data?.available?.length) {
          setWatchlistPick((current) => current || data.available.find((item) => !data.keys.includes(item.key))?.key || data.available[0].key);
        }
      })
      .catch(() => null);
  }, [authUser?.id]);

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
    }, 2000);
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
      if (payload.status === 'done' || payload.status === 'error') {
        fetch(`/api/runs/${id}`).then((r) => r.ok ? r.json() : null).then((fresh) => {
          if (fresh) {
            setRun(fresh);
            setRuns((items) => items.map((item) => item.id === fresh.id ? fresh : item));
          }
        }).catch(() => null);
      }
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
    setAutoSpeak(false);
    setRun(fresh);
    setTab('log');
    setMemoryHits([]);
    setGuideHits([]);
    window.history.replaceState({}, '', `/f/${id}`);
    connect(id);
  };

  const startRun = async (useDemo = false, overrideQuestion?: string) => {
    const actualQuestion = useDemo ? demo?.question : (overrideQuestion ?? question.trim());
    if (!actualQuestion || busy) return;
    setAutoSpeak(!!overrideQuestion);
    if (overrideQuestion) setQuestion(overrideQuestion);
    setBusy(true);
    try {
      const body: Record<string, unknown> = useDemo
        ? { question: actualQuestion, demo: true }
        : { question: actualQuestion };
      if (!useDemo && audioBase64) {
        body.audioBase64 = audioBase64;
        body.audioMime = audioMime || 'audio/webm';
      }
      if (!useDemo && imageBase64) {
        body.imageBase64 = imageBase64;
        body.imageMime = imageMime || 'image/jpeg';
      }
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
      setGuideHits([]);
      window.history.replaceState({}, '', `/f/${created.id}`);
      connect(created.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not start the flight');
    } finally {
      setBusy(false);
    }
  };

  const playBriefingAudio = async (data: { audioBase64?: string; mime?: string }) => {
    if (!data.audioBase64) return;
    briefingAudio.current?.pause();
    const audio = new Audio(`data:${data.mime || 'audio/mpeg'};base64,${data.audioBase64}`);
    briefingAudio.current = audio;
    await audio.play().catch(() => null);
  };

  const playBriefing = async (refresh = false) => {
    if (briefingBusy) return;
    if (!refresh && briefing?.audioBase64) {
      await playBriefingAudio(briefing);
      return;
    }
    setBriefingBusy(true);
    try {
      const response = await fetch('/api/briefing', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Briefing failed');
      const next = { text: data.text, audioBase64: data.audioBase64, mime: data.mime, date: data.date, almanac: data.almanac, sources: data.sources };
      setBriefing(next);
      await playBriefingAudio(next);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Briefing failed');
    } finally {
      setBriefingBusy(false);
    }
  };

  const onPickAudio = async (file: File | null) => {
    if (!file) return;
    try {
      const { base64, mime } = await fileToBase64(file);
      setAudioBase64(base64);
      setAudioMime(mime);
      setAudioName(file.name);
    } catch {
      alert('Could not read that audio file.');
    }
  };

  const onPickImage = async (file: File | null) => {
    if (!file) return;
    try {
      const { base64, mime } = await fileToBase64(file);
      setImageBase64(base64);
      setImageMime(mime || 'image/jpeg');
      setImageName(file.name);
      setImagePreview(URL.createObjectURL(file));
    } catch {
      alert('Could not read that photo.');
    }
  };

  const clearImage = () => {
    setImageBase64(null);
    setImageMime(null);
    setImageName('');
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
  };

  const toggleRecording = async () => {
    if (recording) {
      recorder.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' });
        setTranscribing(true);
        try {
          const { base64, mime } = await fileToBase64(blob);
          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType: mime }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Transcription failed');
          const transcript = String(data.text || '').trim();
          if (transcript) {
            setQuestion(transcript);
            // a voice field note runs the flock immediately and speaks the answer back
            void startRun(false, transcript);
          }
        } catch (error) {
          alert(error instanceof Error ? error.message : 'Transcription failed');
        } finally {
          setTranscribing(false);
        }
      };
      recorder.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      alert('Microphone access was not available.');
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

  const loadJournal = async () => {
    setJournalBusy(true);
    try {
      const response = await fetch('/api/box/journal');
      const data = await response.json();
      setJournal(data);
    } finally {
      setJournalBusy(false);
    }
  };

  const loadProof = async () => {
    setProofBusy(true);
    try {
      const response = await fetch('/api/proof');
      setProof(await response.json());
    } finally {
      setProofBusy(false);
    }
  };

  const updateWatchlist = async (speciesKey: string, watched: boolean) => {
    if (watchlistBusy) return;
    setWatchlistBusy(true);
    try {
      const response = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speciesKey, watched }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Watchlist update failed');
      setWatchlist(data);
      const next = data.available?.find((item: { key: string }) => !data.keys.includes(item.key));
      if (next) setWatchlistPick(next.key);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Watchlist update failed');
    } finally {
      setWatchlistBusy(false);
    }
  };

  const openTab = (next: 'log' | 'memory' | 'journal' | 'proof') => {
    setTab(next);
    if (next === 'journal') void loadJournal();
    if (next === 'proof') void loadProof();
  };

  const searchGuide = async () => {
    if (!guideQuery.trim()) return;
    setGuideBusy(true);
    try {
      const response = await fetch('/api/birds/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: guideQuery, topK: 6 }),
      });
      const data = await response.json();
      setGuideHits(data.candidates || []);
    } finally {
      setGuideBusy(false);
    }
  };

  const newFlight = () => {
    events.current?.close();
    setAutoSpeak(false);
    setRun(null);
    setMemoryHits([]);
    setGuideHits([]);
    setTab('log');
    window.history.replaceState({}, '', '/');
  };

  const agentCounts = useMemo(() => {
    const counts: Record<string, number> = { scout: 0, skeptic: 0, weaver: 0 };
    for (const trace of run?.traces || []) {
      if (trace.agent in counts) counts[trace.agent]++;
    }
    return counts;
  }, [run?.traces]);

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    setAuthUser(null);
  };

  const toggleSweater = () => {
    setSweater((value) => {
      const next = !value;
      try { window.localStorage.setItem('murmuration-sweater', next ? '1' : '0'); } catch { /* storage may be unavailable */ }
      return next;
    });
  };

  const pineconeLabel = health?.pinecone === 'connector'
    ? 'Pinecone connector'
    : health?.pinecone === 'api-key'
      ? 'Pinecone API'
      : 'Pinecone not connected';

  const liveStatus = run
    ? `${STATUS_COPY[run.status]}${run.status === 'done' && run.answer?.identification ? `. ${run.answer.identification.commonName} identified.` : ''}${run.status === 'error' && run.error ? `. ${run.error}` : ''}`
    : 'Ready for a field note.';

  return (
    <div className={`app-shell ${sweater ? 'ugly-sweater' : ''}`}>
      <a className="skip-link" href="#main">Skip to main content</a>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{liveStatus}</div>
      <header className="topbar">
        <button className="brand" onClick={newFlight}>
          <BirdMark size={27} />
          <span>MURMURATION</span>
          <small>backyard birding flock · Pinecone memory</small>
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
          {authConfigured && (authUser ? (
            <span className="auth-chip signed-in">
              {authUser.picture && <img src={authUser.picture} alt="" />}
              <span>{authUser.name}</span>
              <button onClick={signOut}>Sign out</button>
            </span>
          ) : (
            <a className="auth-chip" href="/api/auth/login">Sign in with WorkOS</a>
          ))}
          <button className={`sweater-toggle ${sweater ? 'active' : ''}`} onClick={toggleSweater}>
            {sweater ? 'Ugly sweater: on' : 'Ugly sweater'}
          </button>
          <span className={`connection ${health?.pinecone || 'none'}`}>
            <i /> {pineconeLabel}
          </span>
          {run && <button className="new-flight" onClick={newFlight}><Plus size={15} /> New flight</button>}
        </div>
      </header>

      {authError && (
        <div className="auth-banner">
          <AlertTriangle size={14} />
          <span>Sign-in did not finish: {authError}</span>
          <button onClick={() => setAuthError(null)}>Dismiss</button>
        </div>
      )}

      {!run ? (
        <main className="landing" id="main">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14} /> Fly.io Hackmas · Pinecone × Sprites</div>
            <h1>What was that bird?<br /><em>Release a flock.</em></h1>
            <p className="hero-lede">
              Describe what you saw or heard, drop in a recording, add a photo, or speak a voice note. Three
              investigators search a curated North American bird guide in Pinecone, argue through a shared
              memory, and leave you a cited field note with the dissent intact. Follow up by voice, hear the
              flock debate, and build a yard almanac that remembers every first sighting and watchlist hit.
            </p>

            <div className="question-box">
              <label htmlFor="question">What did you see or hear?</label>
              <textarea
                id="question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="e.g. Small brown bird with a white stripe over the eye, hopping on the lawn, sharp chip call…"
                rows={4}
              />
              <div className="source-row">
                <input
                  ref={fileInput}
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={(event) => onPickAudio(event.target.files?.[0] || null)}
                />
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(event) => onPickImage(event.target.files?.[0] || null)}
                />
                <button className="note-toggle" onClick={() => photoInput.current?.click()}>
                  <Upload size={15} /> {imageName ? `Photo: ${imageName.slice(0, 22)}` : 'Add a photo (optional)'}
                </button>
                <button className="note-toggle" onClick={() => fileInput.current?.click()}>
                  <Upload size={15} /> {audioName ? `Audio: ${audioName.slice(0, 22)}` : 'Add a recording (optional)'}
                </button>
                <button className={`note-toggle voice-primary ${recording ? 'recording' : ''}`} onClick={toggleRecording} disabled={transcribing || busy} title="Speak a field note. The flock identifies the bird and reads the answer aloud.">
                  {transcribing ? <Loader2 className="spin" size={15} /> : recording ? <Square size={15} /> : <Mic size={15} />}
                  {transcribing ? 'Listening…' : recording ? 'Stop and identify' : 'Voice field note'}
                </button>
                {audioBase64 && (
                  <button className="note-toggle" onClick={() => { setAudioBase64(null); setAudioMime(null); setAudioName(''); }}>
                    Remove audio
                  </button>
                )}
                {imageBase64 && (
                  <button className="note-toggle" onClick={clearImage}>
                    Remove photo
                  </button>
                )}
              </div>
              {(imagePreview || audioName) && (
                <div className="attach-preview">
                  {imagePreview && <img src={imagePreview} alt="Your bird photo" />}
                  <span>
                    {imagePreview ? 'Photo will be embedded with Gemini Embedding 2 and searched in Pinecone. ' : ''}
                    {audioName ? 'Recording will be embedded and searched too.' : ''}
                  </span>
                </div>
              )}
              <div className="preset-row">
                <span>Try a field note:</span>
                {PRESETS.map((preset) => (
                  <button key={preset.label} onClick={() => setQuestion(preset.text)}>{preset.label}</button>
                ))}
              </div>
              <div className="launch-row">
                <button className="primary" disabled={!question.trim() || busy} onClick={() => startRun(false)}>
                  {busy ? <Loader2 className="spin" size={18} /> : <Zap size={18} />}
                  Release the flock <ArrowRight size={17} />
                </button>
                <span>3 agents · 2 Sprites · 6 connectors</span>
              </div>
            </div>

            {watchlist && (
              <div className="watchlist-box">
                <div className="watchlist-head">
                  <div>
                    <strong><Sparkles size={14} /> {watchlist.scope === 'personal' ? `${watchlist.observerName ? `${watchlist.observerName}'s` : 'Your'} watchlist` : 'Shared yard watchlist'}</strong>
                    <p>Name a target species. The flock flags it when a flight matches, and Flock Radio announces it.</p>
                  </div>
                  <span className="watchlist-count">{watchlist.targets.length} {watchlist.targets.length === 1 ? 'target' : 'targets'}</span>
                </div>
                {watchlist.targets.length > 0 && (
                  <div className="watchlist-targets">
                    {watchlist.targets.map((target) => (
                      <span className="watchlist-chip" key={target.key}>
                        {target.image && <img src={target.image} alt="" />}
                        {target.name}
                        <button onClick={() => updateWatchlist(target.key, false)} disabled={watchlistBusy} aria-label={`Remove ${target.name} from watchlist`}>×</button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="watchlist-add">
                  <select aria-label="Choose a species to add to the watchlist" value={watchlistPick} onChange={(event) => setWatchlistPick(event.target.value)} disabled={watchlistBusy || !watchlist.available.length}>
                    {watchlist.available.map((item) => (
                      <option key={item.key} value={item.key}>{item.name}{watchlist.keys.includes(item.key) ? ' (watching)' : ''}</option>
                    ))}
                  </select>
                  <button onClick={() => watchlistPick && updateWatchlist(watchlistPick, true)} disabled={watchlistBusy || !watchlistPick || watchlist.keys.includes(watchlistPick)}>
                    {watchlistBusy ? <Loader2 className="spin" size={14} /> : <Plus size={14} />} Add target
                  </button>
                </div>
              </div>
            )}

            <div className="briefing-box">
              <div>
                <strong><Volume2 size={14} /> Daily yard briefing</strong>
                <p>Deepgram reads today’s almanac: first sightings, repeat visitors, watchlist hits, Box notes, and Pinecone memories.</p>
              </div>
              <div className="briefing-actions">
                <button onClick={() => playBriefing(false)} disabled={briefingBusy}>
                  {briefingBusy ? <Loader2 className="spin" size={15} /> : <Volume2 size={15} />}
                  {briefing ? 'Replay briefing' : 'Hear today’s briefing'}
                </button>
                {briefing && (
                  <button className="briefing-refresh" onClick={() => playBriefing(true)} disabled={briefingBusy} title="Generate a fresh briefing from the latest yard activity">
                    Refresh
                  </button>
                )}
              </div>
              {briefing && <p className="briefing-text">“{briefing.text}”</p>}
              {briefing?.almanac && (
                <div className="briefing-highlights">
                  {briefing.date && <span className="briefing-date">{briefing.date}</span>}
                  {briefing.almanac.firstSightings[0] && (
                    <span><strong>First sighting</strong> {briefing.almanac.firstSightings[0].commonName} · {formatDate(briefing.almanac.firstSightings[0].firstSeen)}</span>
                  )}
                  {briefing.almanac.repeatVisitors[0] && (
                    <span><strong>Repeat visitor</strong> {briefing.almanac.repeatVisitors[0].commonName} ×{briefing.almanac.repeatVisitors[0].count}</span>
                  )}
                  {briefing.almanac.watchlistHits[0] ? (
                    <span className="watchlist-hit"><strong>Watchlist hit</strong> {briefing.almanac.watchlistHits[0].commonName} · {formatDate(briefing.almanac.watchlistHits[0].date)}</span>
                  ) : briefing.almanac.watchlistTargets[0] ? (
                    <span><strong>Watching for</strong> {briefing.almanac.watchlistTargets[0]}</span>
                  ) : null}
                </div>
              )}
            </div>

            {yard && yard.sightings > 0 && (
              <div className="yard-almanac">
                <div className="yard-head">
                  <div>
                    <span className="eyebrow"><Sparkles size={12} /> {yard.scope === 'personal' ? `${yard.observerName ? `${yard.observerName}'s` : 'Your'} yard almanac` : 'Shared yard almanac'}</span>
                    <strong>{yard.speciesCount} {yard.speciesCount === 1 ? 'species' : 'species'} remembered</strong>
                    <p>First sightings and repeat visits stay with the flock across Box notes and Pinecone yard memory.</p>
                  </div>
                  <span className="yard-count">{yard.sightings}<small>{yard.sightings === 1 ? 'sighting' : 'sightings'}</small></span>
                </div>
                <div className="yard-species">
                  {yard.species.slice(0, 5).map((item) => (
                    <button key={item.commonName} onClick={() => loadRun(item.latestRunId)} title={`Open the latest ${item.commonName} flight`}>
                      {item.image ? <img src={item.image} alt="" /> : <span className="yard-dot" />}
                      <span>
                        <strong>{item.commonName}</strong>
                        <small>{item.count} {item.count === 1 ? 'sighting' : 'sightings'} · first {formatDate(item.firstSeen)}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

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
                {demo.imageUrl && <img src={demo.imageUrl} alt="Northern cardinal" className="demo-photo" />}
                {demo.audioUrl && <audio controls src={demo.audioUrl} preload="none" className="demo-audio" />}
                <p>{demo.speciesCount || 50} North American species · Wikipedia field guide · Gemini multimodal text/audio/photo vectors · Pinecone hybrid search</p>
                <div className="demo-actions">
                  <button onClick={() => startRun(true)} disabled={busy}>
                    Fly the demo <ArrowRight size={16} />
                  </button>
                  {runs.some((item) => item.status === 'done' && item.answer) && (
                    <button className="demo-secondary" onClick={() => {
                      const latest = runs.find((item) => item.status === 'done' && item.answer);
                      if (latest) void loadRun(latest.id);
                    }}>
                      Open latest field note
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      ) : (
        <main className="workspace" id="main">
          <section className="run-heading">
            <div>
              <span className={`run-status ${run.status}`}><i /> {STATUS_COPY[run.status]}</span>
              {run.observer && <span className="observer-chip">Observer: {run.observer.name}</span>}
              <h1>{run.question}</h1>
              <div className="run-attachments">
                {run.imageUrl && <img src={run.imageUrl} alt="Uploaded bird" className="run-photo" />}
                {run.audioUrl && <audio controls src={run.audioUrl} preload="none" className="run-audio" />}
              </div>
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
                <button className={tab === 'log' ? 'active' : ''} onClick={() => openTab('log')}>
                  <Radio size={14} /> Flight log <em>{run.traces.length}</em>
                </button>
                <button className={tab === 'memory' ? 'active' : ''} onClick={() => openTab('memory')}>
                  <Database size={14} /> Pinecone memory & field guide
                </button>
                <button className={tab === 'journal' ? 'active' : ''} onClick={() => openTab('journal')}>
                  <BookOpen size={14} /> Box journal
                </button>
                <button className={tab === 'proof' ? 'active' : ''} onClick={() => openTab('proof')}>
                  <Check size={14} /> Proof
                </button>
              </div>

              {tab === 'log' ? (
                <div className="trace-list">
                  {run.traces.length === 0 && (
                    <div className="empty-log"><Loader2 className="spin" size={20} /> Waiting for the first traces…</div>
                  )}
                  {[...run.traces].reverse().map((trace) => <TraceCard key={trace.id} trace={trace} sources={run.sources} />)}
                </div>
              ) : tab === 'memory' ? (
                <div className="memory-explorer">
                  <p className="memory-explainer">
                    Query the same shared memory the agents use. The flock writes traces into Pinecone with <strong>hosted embeddings + BM25 full-text</strong> fused by RRF.
                  </p>
                  <div className="memory-search">
                    <Search size={16} />
                    <input
                      aria-label="Search the flock's Pinecone memory"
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

                  <div className="guide-search-block">
                    <p className="memory-explainer">
                      Inspect the <strong>Pinecone field guide</strong>: BM25 + hosted llama embeddings in one index, Gemini multimodal vectors in a second, fused and reranked.
                    </p>
                    <div className="memory-search">
                      <Search size={16} />
                      <input
                        aria-label="Search the Pinecone bird field guide"
                        value={guideQuery}
                        onChange={(event) => setGuideQuery(event.target.value)}
                        onKeyDown={(event) => event.key === 'Enter' && searchGuide()}
                        placeholder="Search 50 North American bird species…"
                      />
                      <button onClick={searchGuide} disabled={guideBusy || !guideQuery.trim()}>
                        {guideBusy ? <Loader2 className="spin" size={15} /> : 'Search guide'}
                      </button>
                    </div>
                    <div className="guide-results">
                      {guideHits.map((candidate) => (
                        <article className="guide-hit" key={candidate.species_key}>
                          {candidate.image && <img src={candidate.image} alt={candidate.common_name} />}
                          <div>
                            <h3>{candidate.common_name} <em>{candidate.scientific_name}</em></h3>
                            <p>{candidate.text.slice(0, 180)}…</p>
                            <RankChips candidate={candidate} />
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                </div>
              ) : tab === 'journal' ? (
                <div className="journal-panel">
                  <p className="memory-explainer">
                    Every completed field note, species photo, and recording is archived to Box. Earlier notes are also read back into the flock's context on new flights.
                  </p>
                  {journalBusy && <div className="empty-log"><Loader2 className="spin" size={18} /> Opening your Box journal…</div>}
                  {!journalBusy && journal?.folderUrl && (
                    <a className="box-folder journal-folder-link" href={journal.folderUrl} target="_blank" rel="noreferrer">
                      Open {journal.folderName || 'Murmuration Yard Journal'} in Box <ExternalLink size={12} />
                    </a>
                  )}
                  <div className="journal-list">
                    {(journal?.entries || []).map((entry) => (
                      <a className="journal-entry" key={entry.id} href={entry.url} target="_blank" rel="noreferrer">
                        <span className={`journal-kind ${entry.kind}`}>{entry.kind}</span>
                        <span className="journal-name">{entry.name}</span>
                        <small>{entry.createdAt ? new Date(entry.createdAt).toLocaleDateString() : ''}</small>
                        <ExternalLink size={11} />
                      </a>
                    ))}
                  </div>
                  {!journalBusy && journal && !(journal.entries || []).length && (
                    <div className="memory-empty"><BookOpen size={24} /><p>No Box journal entries yet. Complete a flight to archive the first field note.</p></div>
                  )}
                </div>
              ) : (
                <div className="proof-panel">
                  <p className="memory-explainer">
                    Live runtime proof from this Sprite. Every provider is reached through the Sprites connector gateway, so no raw provider keys live in the process environment.
                  </p>
                  {proofBusy && <div className="empty-log"><Loader2 className="spin" size={18} /> Reading runtime proof…</div>}
                  {proof && (
                    <>
                      <div className={`proof-zero ${proof.zeroRawKeys ? 'ok' : 'warn'}`}>
                        {proof.zeroRawKeys ? <Check size={15} /> : <AlertTriangle size={15} />}
                        {proof.zeroRawKeys
                          ? '0 raw provider keys in the Sprite environment'
                          : `Raw keys found in env: ${proof.rawKeysInEnv.join(', ')}`}
                      </div>
                      <h3 className="proof-heading">Connectors</h3>
                      <div className="proof-grid">
                        {Object.entries(proof.connectors).map(([name, on]) => (
                          <div className={`proof-item ${on ? 'on' : 'off'}`} key={name}>
                            <i /> <strong>{name}</strong> <span>{on ? 'connected' : 'off'}</span>
                          </div>
                        ))}
                      </div>
                      <h3 className="proof-heading">Runtime</h3>
                      <dl className="proof-list">
                        <div><dt>Sprite</dt><dd>{proof.runtime.sprite || 'local'}</dd></div>
                        <div><dt>Node</dt><dd>{proof.runtime.node}</dd></div>
                        <div><dt>Primary model</dt><dd>{proof.runtime.model}</dd></div>
                        <div><dt>Alternate model</dt><dd>{proof.runtime.altModel}</dd></div>
                        <div><dt>Memory index</dt><dd>{proof.runtime.memoryIndex} / {proof.runtime.memoryNamespace}</dd></div>
                        <div><dt>Field guide indexes</dt><dd>{proof.runtime.birdsIndex} + {proof.runtime.fieldIndex}</dd></div>
                        {proof.voiceSprite?.configured && (
                          <div><dt>Voice Sprite</dt><dd>{proof.voiceSprite.sprite || 'murmuration-voice'} · {proof.voiceSprite.ok ? 'connected' : 'unreachable'}</dd></div>
                        )}
                      </dl>
                      <h3 className="proof-heading">Corpus and retrieval</h3>
                      <dl className="proof-list">
                        <div><dt>Species</dt><dd>{proof.corpus.species}</dd></div>
                        <div><dt>Species text docs</dt><dd>{proof.corpus.speciesDocs}</dd></div>
                        <div><dt>Audio clips</dt><dd>{proof.corpus.audioClips}</dd></div>
                        <div><dt>Photos</dt><dd>{proof.corpus.photos}</dd></div>
                        <div><dt>Fusion</dt><dd>{proof.retrieval.fusion}</dd></div>
                        <div><dt>Signals</dt><dd>{proof.retrieval.signals.join(' · ')}</dd></div>
                      </dl>
                    </>
                  )}
                </div>
              )}
            </section>

            <aside className="panel answer-panel">
              <AnswerPanel run={run} autoSpeak={autoSpeak} yard={yard} />
            </aside>
          </div>
        </main>
      )}

      <footer>
        <span>Built during Fly.io Hackmas · Runs on a Sprite · 6 live connectors, 0 raw keys</span>
        <span>Pinecone field guide + memory · Gemini multimodal vectors · hybrid RRF · reranking · Deepgram voice · Box archive · WorkOS identity</span>
      </footer>
    </div>
  );
}
