# Fly.io Hackmas — competitive research & Murmuration gap analysis

**Research date:** 2026-12-28 (UTC) · **Event:** Dec 26, 2026 → Jan 1, 2027 (submissions close midnight PST Jan 1)
**Data source:** Mindcase Twitter/X API — every `@flydotio` mention per day (top-level + replies), `from:flydotio`, and a `@pinecone (hackmas OR sprites OR flydotio)` sweep.
**Raw tracker:** `research/report.md` · `research/latest.json` · `research/snapshots/` · `research/cache/`
**Re-run:** `node scripts/track_hackmas.mjs` (incremental; ~$0.00–0.25 per run; key in gitignored `.env`)

> Why `@flydotio` mentions and not `hackmas`? A plain `hackmas` search is ~50% polluted by **Context.dev's separate hackathon at hackmas.dev** (different prizes, different rules, 1,000+ entries). The Fly.io Hackmas rules require tagging `@flydotio`, so mention-search is the clean, complete funnel.

---

## 1. What the rules actually reward

From <https://fly.io/hackmas/>:

| Requirement / prize | Detail |
|---|---|
| Must be an agent that **runs on a Fly Sprite** | Persistent Linux computer; disk survives sleep/restart. |
| Must use **at least one Sprites connector** | Key stays outside the Sprite; agent calls the service through the Fly gateway. |
| Must be **built during Hackmas** (Dec 26 – Jan 1) | Multiple submissions allowed. |
| **Share** | Post on X, Bluesky, LinkedIn, or Reddit with a short demo and **tag @flydotio**. Video demos earn "bonus points" (not scored). |
| **Submit** | Google Form with code link, demo link, and 1–2 sentences. Deadline midnight PST Jan 1. |
| **Prizes** | $2,500 grand · $1,500 second · $1,000 Ugliest Sweater (interface/design/concept) · Box $1,500 · **Pinecone AirPods Pro 3** · WorkOS M5Stack StopWatch · Deepgram Startup Program · top 100 get stickers. Announced Jan 4–7 by email. |

**Pinecone prize (from the Fly × Pinecone video summary):** AirPods Pro 3 for the **most unusual or creative use of Pinecone**, especially projects using newer releases like **pg_pinecone** and the **Documents API/index** for **hybrid search** and **hosted embeddings**. Arjun's suggested directions: semantic search over a North American bird Wikipedia dataset, multimodal audio search (Gemini embedding 2 for bird sounds), parallel agents on Sprites, Pinecone slices as a shared trace store/message board, and a bird Wikipedia race game.

---

## 2. Official @flydotio cadence so far

| Date (UTC) | Post | Views | Likes |
|---|---|---:|---:|
| Dec 26 13:00 | Hackmas launch: build a personal agent on a Sprite with ≥1 connector; judges @Box @WorkOS @pinecone @DeepgramAI | 661k | 1,295 |
| Dec 27 16:03 | **Meet our 1st Hackmas judge: @pinecone** — use their connector, win AirPods; links the Fly × Pinecone YouTube chat | 5.1k | 44 |
| Dec 28 14:08 | Meet our #Hackmas judge: @WorkOS — M5Stack StopWatch | 1.8k | 37 |

Only 3 official posts so far; daily partner drops (Box, Deepgram, more) are still to come Dec 29–31. **Pinecone was the day-1 partner**, so the Pinecone-tagged projects posted Dec 26–28 are the ones judges have had the longest to see.

---

## 3. The bar on X (snapshot Dec 24–28 UTC)

### Volume

| Metric | Count |
|---|---:|
| Non-official `@flydotio` mentions | 294 |
| Unique authors mentioning @flydotio | 212 |
| Project threads detected | **111** |
| Unique project authors | 100 |
| **Pinecone projects** | **18** |
| Projects with video | 56 (50%) |
| Projects with any media | 63 |
| Projects with code link | 57 |
| Projects with demo link | 82 |
| Murmuration posts found | **0** ⚠️ |

| Day | Mentions | Projects | Pinecone projects | Official posts |
|---|---:|---:|---:|---:|
| Dec 24 | 9 | 0 | 0 | 0 |
| Dec 25 | 7 | 3 | 0 | 0 |
| Dec 26 | 97 | 34 | 5 | 1 |
| Dec 27 | 67 | 36 | 3 | 1 |
| Dec 28 | 114 | 38 | 5 | 1 |

**Takeaway:** steady ~35–40 new project posts/day and accelerating. Expect a large deadline wave Dec 30–Jan 1. The category is crowded (111 projects already), but **engagement is low**: the top project post has only ~457 views / 13 likes, and most sit at 20–250 views. A genuinely good video + clear hook can still dominate attention.

### Top projects overall (by engagement)

| # | Author | Views | Likes | Media | Pinecone | Pitch |
|---:|---|---:|---:|---|---|---|
| 1 | @Timidan_x (2.1k) | 457 | 13 | video | — | Spool: tell it about your day; at night it finds notes that belong together |
| 2 | @maazi_mahrez (325) | 426 | 6 | video | ✅ | **Doris**: an agent that tests your app the awkward ways; Pinecone = memory of past bugs |
| 3 | @0xKiter (500) | 392 | 5 | video | ✅ | **Assembly Point**: household hospital-week readiness drill; Box evidence, role-scoped Pinecone chunks |
| 4 | @mikehostetler (8.3k) | 354 | 5 | image | — | (general Sprites v2 commentary, not a Hackmas entry) |
| 5 | @misterram143s (2.1k) | 288 | 5 | video | — | **Bouncer**: repo guard that catches leaked keys before they ship |
| 6 | @Arlor09 (634) | 240 | 5 | video | ✅ | **Red**: voice-over producer; Pinecone finds lines by meaning **or humming**; ugly-sweater UI |
| 7 | @0xHumanID (65) | 168 | 11 | none | — | **SweaterLedger**: bounty-deadline agent in ugly sweater, GitHub connector |
| 8 | @misterram143s | 226 | 4 | video | — | **FORTY YEARS**: answers from film production notes via GitHub connector |
| 9 | @attrito_ (498) | 164 | 9 | video | — | **But Wait**: shopping channel that sells you your own to-do list |
| 10 | @Hoagie78Ai (203) | 237 | 1 | video | — | **Hoagie Review**: narrated UX bug walkthroughs |
| 11 | @xumuHL (90) | 232 | 1 | video | ✅ | **Receipt Agent**: audits AI "fixed, shipped" claims; Pinecone dedupes paraphrased claims (0.923) |
| 12 | @amao13013 (16) | 221 | 0 | video | — | **Grant Scout**: screens bounties via GitHub connector |

### The Pinecone leaderboard (18 projects — the real bar for the AirPods)

| # | Project / author | Views | Likes | Video | Code | How it uses Pinecone |
|---:|---|---:|---:|---|---|---|
| 1 | **Doris** — @maazi_mahrez | 426 | 6 | ✅ | — | Memory of past bugs while an agent tests your app; Sprites checkpoint rewind, Deepgram voice, Box reports |
| 2 | **Assembly Point** — @0xKiter | 392 | 5 | ✅ | ✅ | Role-scoped chunk retrieval; Box-verified evidence; WorkOS + Deepgram; 4 connectors |
| 3 | **Red** — @Arlor09 | 240 | 5 | ✅ | ✅ | Semantic + **humming/audio** search for recorded voice-over lines; WorkOS login; wrote a missing WorkOS connector PR; ugly-sweater UI |
| 4 | **Receipt Agent** — @xumuHL | 232 | 1 | ✅ | ✅ | Semantic duplicate-claim memory (0.923 score shown); GitHub/Box evidence; 7-tweet thread |
| 5 | **Release Rescuer** — @DYhunter_7 | 197 | 2 | — | — | Release-readiness agent with Pinecone memory |
| 6 | **Deep Creator Sprite** — @hyleean | 100 | 1 | ✅ | ✅ | Multi-tenant UGC creator; **Pinecone namespace per brand**; 8 connectors; SSRF-locked |
| 7 | **Who Pays?** — @MdFaizan711 | 85 | 2 | ✅ | ✅ | Warranty/insurance claim agent; Deepgram + Gemini + Pinecone + Box all via connectors |
| 8 | **Scrooge** — @IntitechDev | 79 | 1 | ✅ | ✅ | Adversarial PR agent; 42/42 tests, 100% detection, 0 FP; all 4 partner connectors |
| 9 | **Giveaway Hunter** — @thehamburglar33 (3.7k) | 63 | 1 | — | — | Finds giveaways, reads fine print; OpenAI + Pinecone + Box + WorkOS connectors |
| 10 | **Test Drive** — @SHAHEEDx69 | 58 | 2 | ✅ | ✅ | Evaluates 3 note apps against your own files; 45 trials; all 4 connectors |
| 11 | **Gateman** — @aviehub | 51 | 0 | ✅ | — | Scam-learning agent for parents; Pinecone memory + Deepgram voice; strong narrative |
| 12 | **Farol** — @devjp991 | 44 | 1 | ✅ | ✅ | Self-healing video pipeline; Pinecone memory, Box archive, Deepgram brief, custom API connector |
| 13 | **Memory Customs** — @UNgethe | 41 | 1 | — | — | Protects agent memory from prompt injection; WorkOS + Pinecone + Deepgram |
| 14 | **Mortimer** — @_pokemon13 | 40 | 0 | ✅ | ✅ | "Shazam for trades": ~120,000 chart shapes searched with Pinecone; talks you out of bad trades |
| 15 | **Snowshift** — @jefferyferguson | 32 | 0 | ✅ | — | Animation studio continuity agent; Pinecone + Deepgram + WorkOS (+Box pending) |
| 16 | **Satpam Dompet** — @fahlevifakhriz | 22 | 0 | — | — | Scam-message triage with Pinecone + Deepgram connectors |
| 17 | **Gatekeeper** — @TheBannedEp | 17 | 0 | — | ✅ | Bug-bounty triage with 7-question gate + Pinecone duplicate memory |
| 18 | **VaultPine** — @zuhalsicim | 11 | 0 | — | ✅ | Personal knowledge/governance; llama-text-embed-v2 + 1024-d vector search + BGE cross-encoder rerank; 6 connectors; SHA-256 audit chain |

*(Tracker counts 18 distinct Pinecone projects; a few multi-project authors and self-thread replies are grouped by conversation.)*

### What the Pinecone field is doing — and what nobody is doing

**Crowded patterns:**
- "Pinecone as memory" (past bugs, duplicate claims, user profile, past scams) — ~12 of 18.
- "Zero keys on the Sprite" security framing — table stakes now; many projects list all 4 partner connectors.
- Ugly-sweater UI/theme — a whole subgenre (SweaterDuty, SpriteGate, Ugly Sweater Agent, Sir Tinsel, SweaterOps, Red's sweater, SweaterClaus 9000, etc.). The $1,000 sweater prize is crowded.
- Video demo + first-person narrative ("I built…", "Meet…", "I hate X so I built Y") is the norm among top posts. 50% of projects have video.

**Rare / differentiating signals:**
- **Showing retrieval internals** (semantic vs lexical ranks, RRF, rerank scores) — nobody on X is visibly doing this. VaultPine names the models; Receipt Agent shows one similarity score.
- **Multi-agent shared memory** with cross-examination/disagreement — nobody is doing this. Most are single-agent assistants.
- **Audio/multimodal search** — only Red (humming) touches it. The video's bird-sound / Gemini embedding 2 idea is **unclaimed on X** as of Dec 28.
- **Unusual dataset** — Mortimer (120k chart shapes) is the closest to "unusual/creative"; a curated bird Wikipedia + bird-sound corpus would be a direct answer to the video's prompt.
- **pg_pinecone / slices** — no post mentions `pg_pinecone` or Pinecone slices yet.
- **Birds / Murmuration theme** — no other project is using the bird/murmuration motif; it is memorable and directly matches Arjun's example. Our name and boids UI already own it.

---

## 4. Murmuration audit — what we have vs. what is missing

### What is strong (already in repo)

- **Concept fit:** "Don't ask one agent. Release a flock." Three investigators (Scout / Skeptic / Weaver) work in parallel, write atomic source-linked traces into Pinecone, cross-examine each other through Pinecone hybrid search, and the final field note preserves citations and disagreement.
- **Deep Pinecone usage in code (`src/server/pinecone.ts`):**
  - Documents API index with schema: `text` field with `full_text_search` (English stemming) + `embed` (`llama-text-embed-v2`), `title` full-text.
  - `score_by` semantic (embed) + lexical (text) with `fusion: rrf`, `include_scores`, per-clause ranks surfaced in UI.
  - Metadata filters by `run_id` to separate flights while recalling prior flights.
  - `bge-reranker-v2-m3` reranking for synthesis.
  - Connector mode via `PINECONE_GATEWAY_URL` (key never on Sprite) + direct API-key mode for local dev.
- **Product/UI:** React UI with canvas boids flock animation, live SSE run events, trace inspector, Pinecone memory search panel showing semantic vs lexical ranks, demo sources, persistent run history on Sprite disk.
- **Demo narrative + 60-second script + submission copy** already written in `README.md`.
- **Live Sprite exists:** `murmuration` (org `panja`, created 2026-12-28 17:53 UTC), service `http` on 8080, public URL `https://murmuration-cak42.sprites.app` (and `https://http--murmuration--default--panja.sprites.app`).

### Critical blockers (must fix before anything else)

1. **The live demo is broken and fails the connector rule.**
   - `GET https://murmuration-cak42.sprites.app/api/health` → `{"ok":true,"pinecone":"none",...}`.
   - `flyctl sprites connectors list -s murmuration --json` → **connections: 0, restricted: 0, available: 136**; `flyctl sprites info -s murmuration` → **Connectors: (none in the organization)**.
   - `POST /api/runs` with `demo:true` → run ends `error: "Pinecone is not connected. Add the Pinecone connector to this Sprite, then try again."`
   - **Fix:** create the Pinecone connector for the org/sprite at
     `https://fly.io/dashboard/panja/sprites/connectors/new?type=pinecone&sprite=murmuration`
     (Pinecone connector is `auth_kind: api_key` — it needs a Pinecone API key), grant the `murmuration` sprite access, copy the connector `gateway_base_url`, set `PINECONE_GATEWAY_URL` on the `http` service, restart/redeploy. Then verify `/api/health` reports `pinecone:"connector"` and a demo flight completes end-to-end. **Until this is done, there is no qualifying entry.**
2. **No public post exists for Murmuration.**
   - Tracker searched `@flydotio` mentions, `from:flydotio`, and `murmuration-cak42 OR murmuration-hackmas OR sameerbandaru OR "Murmuration"` → **0 Murmuration posts**.
   - The rules require sharing a demo and tagging `@flydotio`; video earns bonus points. There is no discoverable entry and zero engagement right now.
   - **Fix:** post a 45–60s video demo on X tagging `@flydotio` and `@pinecone` (plus a thread with Pinecone details, live link, code link), and mirror to LinkedIn/Bluesky/Reddit if useful.
3. **Submission form status unknown.** No evidence in repo that the Google Form was submitted. Re-submit before midnight PST Jan 1 with the live Sprite URL, GitHub repo, demo video, and 1–2 sentence description. (Form: linked from fly.io/hackmas.)

### Risks / quality gaps

4. **"Zero keys on the Sprite" story is only half-true.** `scripts/deploy.sh` passes `GOOGLE_AI_API_KEY` directly as a Sprite env var. Only Pinecone is meant to go through the connector. Fix by also wiring the **Gemini connector** (`type=gemini`, available in the org list) and using `GEMINI_GATEWAY_URL` (already supported in `src/server/llm.ts`), so we can honestly say no raw API keys live on the Sprite.
5. **Live demo depends on model key + Pinecone index readiness.** Test the full flight after wiring the connector: index creation via gateway (does `POST /indexes` and schema work through the connector? code uses `X-Pinecone-Api-Version: 2026-10` and Documents API paths), wait-for-documents, hybrid search, rerank via gateway, model fallbacks. Clean the failed run from history (`run_CaCi6VQEia` currently in run store) so judges don't see an error.
6. **Sprite staying alive through judging (Jan 4–7).** Free credit reportedly expires Jan 1 04:00 UTC (see @attrito_ reply in tracker data). Check Fly billing/usage for the org and make sure the Sprite will be reachable when judges click the link. Config currently `auto-idle: false`, public URL, spend limit none.
7. **Not using the "newer releases" hooks visibly.** Code uses Documents API + hosted embeddings + hybrid RRF + rerank (good), but the post/UI doesn't call these out; no pg_pinecone, no slices, no multimodal/audio. To be *most unusual/creative*, we need a stronger visible hook than "research agent with RAG memory".
8. **No video/screenshots yet.** 50% of projects have video, including every top-6 Pinecone project. Bonus points + judges will click a video before reading code.
9. **Secrets hygiene.** The Fly org-wide token and Mindcase key were pasted into chat and saved only in gitignored `.env` (never uploaded by `deploy.sh`). Rotate the Fly token after the event; never commit `.env`.

---

## 5. How we win the Pinecone prize — recommended plan

### Phase 0 — Qualify & go live (today, non-negotiable)

1. Create Pinecone connector + API key, grant `murmuration`, set `PINECONE_GATEWAY_URL`, restart service.
2. (Strongly recommended) add Gemini connector too, remove `GOOGLE_AI_API_KEY` from the service, set `GEMINI_GATEWAY_URL`.
3. Verify live `/api/health` = `pinecone:"connector"`, run the demo flight end-to-end on the public URL, inspect traces, memory search, rerun a second flight to prove cross-flight recall. Clear failed runs.
4. Confirm Sprite stays up through Jan 7 (billing/credits).
5. Post the demo video on X tagging `@flydotio` + `@pinecone`; submit the Google Form. Do this **before** polishing further so we have a valid entry on the board.

### Phase 1 — Make the Pinecone story unmistakable and unusual

Pick one or two differentiators (fastest payoff first):

- **A. "Pinecone as the flock's shared message board" (already 80% built).** Make the UI show the memory layer as a live shared board: each trace has semantic rank, lexical rank, fused RRF score, rerank score; visibly demonstrate a query where BM25 finds the exact term and embeddings find the paraphrase, then RRF fuses them. Record that side-by-side in the video. Nobody else is showing retrieval internals.
- **B. Add the bird/multimodal layer from the video (highest ceiling for "most unusual").** Lean into Murmuration's name: a flock of agents that identify birds from a casual description **and/or a short audio clip** using a North American bird Wikipedia corpus + Gemini embedding 2 audio in the same Pinecone namespace, with hybrid search + rerank, and agents debating uncertain IDs. This directly answers Arjun's on-stage example and is unclaimed on X. Risk: audio embedding access, dataset prep, index schema; needs a time-boxed spike.
- **C. Add an "Ugly Sweater" mode** (CSS/theme toggle + sweater-knitted field-note card) as a cheap shot at the $1,000 sweater prize — but treat as secondary; the sweater field is crowded.
- **D. Optional extras if cheap:** use Pinecone namespaces per agent (`scout`/`skeptic`/`weaver`) or a Pinecone slice as the shared trace store/message board (matches the video's "slices as shared trace store" idea); add a "second flight recalls first flight" moment to the video.

### Phase 2 — Distribution & narrative (daily through Jan 1)

- Post format that works in this feed: personal hook → 30–60s screen recording with voiceover/captions → "Built on @flydotio Sprites + @pinecone connector (no keys on the box)" → live link + code link. Tag `@flydotio @pinecone` in the post, not just replies.
- Reply to the official @flydotio Pinecone judge post and any new daily partner posts with a short demo clip (don't spam; add value).
- Daily build-in-public thread (what the flock did today, one Pinecone insight) to stay visible through the Dec 30–Jan 1 deadline wave.
- Make the first 3 seconds of the video concrete: show the question, three agents flying, traces landing in Pinecone, the disagreement preserved, and the cited answer.
- Keep the live demo zero-friction: pre-seeded demo button, no signup, no API key prompt, fast first result; include a short "if the Sprite is asleep, first click wakes it" note or keep-awake.

### Watchlist for the next 4 days

- Official @flydotio daily partner posts (Box, Deepgram, etc.) — new prize angles and reply opportunities.
- New Pinecone-tagged projects (tracker re-run every few hours) — especially any bird/audio/multimodal or retrieval-internals entry.
- Our own post engagement deltas in `research/report.md` once posted.

---

## 6. Open items for the user

1. **Pinecone API key** (needed to create the connector; connector is `api_key` auth). Also decide whether to add the Gemini connector and drop the raw `GOOGLE_AI_API_KEY` env.
2. **X handle / posting account** and whether to post the demo video from a personal account; confirm the Google Form submission status.
3. **Direction for the differentiator:** ship the existing research-agent story polished (A + C) vs. invest in the bird-sound multimodal angle (B) — this is the main time/risk trade-off for the Pinecone "most unusual" prize.
4. **Fly billing/credits:** confirm the Sprite stays alive through Jan 7 judging.

---

### Appendix — tracker methodology & caveats

- X search caps at 100 rows per query; we split each UTC day into `-filter:replies` and `filter:replies` partitions, plus a dedicated `@pinecone (hackmas OR sprites OR flydotio)` query to recover same-author thread replies that mention @flydotio only in the body. Dec 28 hit 100 in the mixed query; split partitions returned 42 + 73.
- Classification is heuristic: official posts (`author=flydotio`), project threads (non-official @flydotio mentions with Hackmas/Sprite/build signal, grouped by `conversationId`), Pinecone flag (text/quoted text/mentions contain Pinecone, including author thread replies). A handful of borderline non-Hackmas posts may remain; pure chatter, replies to @flydotio, and Context.dev Hackmas posts are excluded.
- Engagement numbers are point-in-time from the API (views/likes/RT/replies at fetch time); deltas appear once a second snapshot exists.
- Total Mindcase spend for this research: ~$0.27 of the $19.63 starting balance.
