# Murmuration

**Don't ask one bot. Release a flock.**

Murmuration is a personal backyard-birding agent that runs on a [Fly Sprite](https://fly.io/sprites). Describe a bird you saw or heard, drop in a recording, or attach a photo, and three investigators (Scout, Skeptic, Weaver) search a curated North American bird field guide in [Pinecone](https://www.pinecone.io/), argue through a shared memory, and leave you a cited field note with the dissent intact.

**Live demo:** [https://murmuration-cak42.sprites.app](https://murmuration-cak42.sprites.app)  
**Source:** [github.com/sameerbandaru/murmuration-hackmas](https://github.com/sameerbandaru/murmuration-hackmas)

Built for [Fly.io Hackmas](https://fly.io/hackmas/), December 2026.

![Murmuration landing page](docs/screenshot-landing.png)

## Why this is not another RAG demo

Pinecone is both the **field guide** and the **flock's shared memory**—and the retrieval is inspectable.

- **Two Pinecone Documents indexes, four retrieval signals:**
  - `murmuration-birds` — hosted hybrid search: BM25 full-text + Pinecone-hosted `llama-text-embed-v2` embeddings, fused with RRF.
  - `murmuration-field` — `dense_vector` field holding **Gemini Embedding 2** multimodal vectors for 50 species descriptions, **93 real bird recordings**, and **49 reference photos** (text, audio, and image in one semantic space).
  - The app fuses both with RRF and reranks species with Pinecone's hosted `bge-reranker-v2-m3`.
- **Three agents share Pinecone as working memory.** Every finding is an atomic, source-linked trace in the `murmuration` index (`yard` namespace). Agents cross-examine each other through hybrid semantic + full-text search, and the final note preserves their disagreements. All agents use DeepSeek v4.1 Flash through the OpenGateway connector, with Amazon Ergo 1.0 available as a fallback model on the same connector.
- **It remembers your yard.** Earlier sightings and traces are recalled on later flights through the same Pinecone memory, and earlier Box field notes are read back into the flock's context.
- **Yard almanac:** a life list built from completed flights shows species remembered, first-seen dates, and repeat visits. Each field note is marked as new to the yard or as the second, third, or later sighting, and Flock Radio opens with the same milestone.
- **Yard watchlist:** observers name target species to watch for. Signed-in observers keep a personal watchlist, anonymous flights share the yard watchlist, and every flight receives the targets in its agent context. A matching identification shows a **Watchlist target spotted** badge and Flock Radio announces it.
- **Daily yard almanac briefing:** one click builds today’s spoken briefing from the yard almanac, watchlist, recent Box field notes, and Pinecone memories. Deepgram reads the date and totals, calls out first sightings and repeat visitors, celebrates watchlist hits, names a target to watch for when none were seen, and ends with one thing to watch for today. The UI shows matching highlight chips beside the transcript.
- **Ask the flock a follow-up:** after a field note lands, type a question or ask it out loud. Deepgram transcribes the voice question, the editor answers from the field note, traces, and candidate evidence, and Deepgram speaks the answer back.
- **Shareable field notes:** every flight has a permalink at `/f/<run>` with a species title, confidence summary, and species photo in Open Graph and Twitter card tags. The field note has a **Copy link** button, and opening a shared link restores that flight directly.
- **Streaming field note:** the answer is published as soon as synthesis finishes, before the synthesis trace upsert and Box archival complete. The observer can start reading and hearing the field note while Box catches up, and the archive block fills in when SHA-256 verification finishes.
- **Accessible and installable:** a skip link, polite live status announcements, labeled search and follow-up controls, visible focus rings, and reduced-motion support for animations and the ugly sweater snow. A web manifest, PNG and SVG icons, and a small service worker let the app install to a phone home screen, launch standalone, and keep a cached shell when offline. API calls always stay live.
- **Hands-free voice field note:** one tap records a spoken description, Deepgram transcribes it, the flock starts immediately, and the finished field note is read aloud. Useful when your hands are full or when using a screen is hard.
- **Flock Radio on a dedicated Voice Sprite:** a second Sprite (`murmuration-voice`) runs only Deepgram speech work and compiles a short audio debate with four Aura-2 voices: Scout, Skeptic, Weaver, and the editor. The main Sprite reaches it through a service grant, matching the multi-Sprite voice report idea from the Deepgram judge video.
- **Ugly sweater mode:** the top bar toggle dresses the app in a knitted red, green, and gold theme for the holiday award.
- **The UI exposes the retrieval layer:** per-signal ranks (BM25, hosted semantic, Gemini text, audio vector, rerank) are shown on every candidate and in the field-guide explorer.
- **Six live Sprites connectors, zero raw keys on the Sprite:** Pinecone, Deepgram (voice in/out), Box (archives every field note, species photo, and recording, and reads earlier notes back into new flights), OpenGateway (OpenAI-compatible LLM), Gemini Embedding 2 (text/audio/photo vectors), and WorkOS (AuthKit sign-in with personal yard memory).

## The flight

1. **Search the field guide** — text and/or audio query hits both Pinecone indexes; candidates are fused and reranked.
2. **Recall** — hybrid search finds relevant traces and past sightings from earlier flights.
3. **Investigate** — Scout (field marks & audio), Skeptic (confusion species), and Weaver (habitat, range, season, yard memory) work in parallel over the candidates.
4. **Remember** — each finding is written to Pinecone with source IDs, confidence, agent, run, and parent metadata.
5. **Cross-examine** — each agent queries shared Pinecone memory and challenges another agent's trace.
6. **Synthesize** — Pinecone reranks the traces; the final field note has a species card, recording, citations, confidence, alternatives, and unresolved disagreement. Deepgram can read it aloud.
7. **Archive and verify** — the field note (Markdown), species photo, and recording are saved to Box in `Murmuration Yard Journal`. Each file is downloaded back through the Box connector and checked with SHA-256, and the field note confirms the species name and citation titles are present. Earlier Box notes are also read back into the next flight, and the **Box journal** tab lists the archive.

## Architecture

```text
Browser (React + canvas boids + audio/voice input)
        │
        ▼
Fly Sprite · Hono server · persistent run history
        │
        ├── Sprites connector → OpenGateway (DeepSeek v4.1 Flash, Amazon Ergo 1.0 fallback) — structured agent calls
        ├── service grant → murmuration-voice Sprite (Deepgram speech only)
        │                   Nova-3 voice notes, Aura-2 field note, yard briefing, four-voice Flock Radio
        ├── Sprites connector → Box — archives field note + photo + recording
        ├── Sprites connector → WorkOS — AuthKit sign-in and observer identity
        ├── Sprites connector → Gemini Embedding 2 — 768-d text + audio vectors
        │
        └── Sprites connector → Pinecone
                    ├── murmuration-birds   hosted embeddings + BM25 + RRF
                    ├── murmuration-field   Gemini multimodal dense vectors
                    ├── murmuration          flock trace memory + yard sightings
                    └── /rerank             bge-reranker-v2-m3
```

![Murmuration architecture](docs/architecture.svg)

## Verification

- **Unit tests:** `npm test` runs 59 tests across 10 files covering Pinecone connector transport, Box file classification, archive verification, and field note content, source matching and identification helpers, model JSON extraction, timeouts, and fallbacks, WorkOS sign-in flow and session helpers, yard almanac aggregation and novelty, watchlist persistence, scoping, and matching, daily briefing highlights and prompts, follow-up prompts, share metadata and HTML escaping, and corpus integrity.
- **Live checks:** `node scripts/verify_live.mjs --with-flight` checks health, installable manifest, icons, and offline shell, zero raw keys, all six connectors, retrieval accuracy, Deepgram voice roundtrip, Box journal, daily briefing highlights, yard almanac, watchlist add and remove, share previews, voice follow-up, streaming before archive, watchlist target flagging, and one end-to-end demo flight.
- **Golden-flight evaluation:** `npm run eval` runs five fixed birding cases and scores identification, point citation coverage, disagreement quality, Box verification, and latency, with history stored in [docs/eval-history.json](docs/eval-history.json). The latest live run passed 5/5 with 100% identification accuracy, 100% point citation coverage, 100% disagreement quality, and 37.8s average flight time, down from 40.8s in the first run. See [docs/EVALS.md](docs/EVALS.md).
- **Latest results:** see [docs/VERIFICATION.md](docs/VERIFICATION.md) and [docs/verification.json](docs/verification.json). At the last run, 35 of 35 checks passed: WorkOS AuthKit is configured and redirects to the hosted sign-in page, the dedicated voice Sprite answers through its service grant, text retrieval reached 11/12 top-1 and 12/12 top-3, audio retrieval reached 5/5 top-1, photo retrieval reached 5/5 top-1, the multimodal query returned Northern cardinal first, Deepgram roundtrip matched exactly, Flock Radio synthesized four Aura-2 voices, the yard almanac aggregated first sightings and repeat visits, watchlist targets were added and removed, the daily briefing called out first sightings, repeat visitors, and watchlist hits, share previews carried the species title and image, the voice follow-up transcribed, answered, and spoke, the installable manifest, icons, and offline shell were served, the field note streamed 3.9 seconds before Box archival completed, and the demo flight identified Northern cardinal at 93% confidence in 30 seconds with 21 traces, flagged the watchlist target, and archived three Box files verified by SHA-256.
- **Design paper:** [docs/WHITE_PAPER.md](docs/WHITE_PAPER.md) explains the retrieval architecture, connector boundaries, evaluation method, and honest limits.
- **Runtime proof:** the **Proof** tab and `GET /api/proof` show active connectors, zero raw provider keys in the Sprite environment, index names, corpus counts, and retrieval signals.

## Sponsor map

| Partner | What it does in Murmuration | Where to verify |
| --- | --- | --- |
| **Fly.io Sprites** | Two Sprites: the main Sprite runs the Hono API and static app on port 8080 with durable disk history, and `murmuration-voice` runs only Deepgram speech work behind a service grant. Every provider call goes through a Sprite connector, and the process environment holds zero raw provider keys. | `/api/proof`, `scripts/verify_live.mjs`, Proof tab |
| **Pinecone** | Two field-guide indexes plus one memory index. `murmuration-birds` runs hosted hybrid search with BM25, `llama-text-embed-v2`, and RRF. `murmuration-field` stores Gemini Embedding 2 vectors for 50 species texts, 93 recordings, and 49 photos. `murmuration` stores flock traces and yard memories. `bge-reranker-v2-m3` reranks candidates and traces. | `/api/birds/search`, Pinecone memory and field guide tab, retrieval benchmark in [docs/VERIFICATION.md](docs/VERIFICATION.md) |
| **Gemini Embedding 2** | Produces 768-d text, audio, and photo vectors through a Custom API connector so all three modalities share one search space. | `POST /api/birds/search` with `query`, `audioBase64`, and `imageBase64` |
| **Deepgram** | Nova-3 transcribes voice field notes and voice follow-up questions. Aura-2 reads the field note and answers aloud, voices the daily almanac briefing, and performs a four-voice Flock Radio debate. All Deepgram calls run on the dedicated `murmuration-voice` Sprite, reached through a service grant. | `POST /api/transcribe`, `POST /api/speak`, `POST /api/briefing`, `POST /api/runs/:id/radio`, `POST /api/runs/:id/ask` |
| **Box** | Archives every field note, species photo, and recording to `Murmuration Yard Journal`, downloads each file back for SHA-256 verification, reads earlier notes into new flights, and powers the Box journal tab. | Box archive block with verified badge, `GET /api/box/journal` |
| **OpenGateway** | OpenAI-compatible LLM connector running DeepSeek v4.1 Flash for agents and synthesis, with Amazon Ergo 1.0 as a fallback model. Hidden reasoning is disabled for structured agent calls so each round returns in seconds, and each call hands off after a 22 second timeout. | `/api/health` model fields, flight log |
| **WorkOS** | AuthKit hosted sign-in with PKCE, state validation, and a signed session cookie. Signed-in observers are written into field notes and get a personal Pinecone yard namespace, personal almanac, and personal watchlist. | Sign in with WorkOS in the top bar, `GET /api/auth/me`, `POST /api/auth/logout` |

## Limits and honest notes

- The field guide covers 50 common North American species. It is not a complete continental list.
- Audio-only matching is weaker than text matching on arbitrary recordings. The signature demo combines a written description with a real recording and photo, and audio is one signal among several.
- Typical flights take 30 to 60 seconds: three agents run two rounds and the editor writes the final note. A stalled model call falls back to the second model after 22 seconds. The landing page also opens the latest completed field note instantly.
- Sign-in is optional. Signed-in WorkOS users get a personal Pinecone yard namespace, personal almanac, and personal watchlist, while anonymous flights share the default yard and watchlist. The Box journal folder is shared per Sprite.
- Model output can still be wrong. The field note shows confidence, alternatives, citations, and preserved disagreement so a person can check the call.
- The corpus uses Wikipedia extracts and Wikimedia Commons recordings with attribution stored in metadata. Rebuilding the corpus requires a Gemini API key and ffmpeg.

## Security

- Every provider credential lives in a Fly Sprites connector. `/api/proof` confirms the Sprite process environment contains zero raw provider keys.
- WorkOS sign-in uses AuthKit with PKCE, single-use state validation, and an HMAC-signed HttpOnly session cookie with SameSite Lax and a seven-day lifetime.
- Responses send nosniff, frame denial, strict referrer policy, and a permissions policy that only allows the microphone for voice notes.
- The interface includes a skip link, live status announcements, explicit labels for search, follow-up, and watchlist controls, visible focus rings, and reduced-motion support.
- Request payloads are capped in the API schema before decoding, and uploads are stored under the Sprite data directory with generated file names.
- Box archives are downloaded back and verified with SHA-256 before the field note shows a verified badge.

## Why this stands out

- It answers the Pinecone judge's own example directly: bird Wikipedia text, Gemini Embedding 2 audio and photo vectors, parallel agents, shared Pinecone memory, and preserved disagreement.
- It makes Pinecone retrieval inspectable: every candidate shows BM25, hosted semantic, Gemini text, audio, photo, and rerank ranks in the UI.
- It turns the flock into a personal yard agent: yard almanac with first sightings and repeat visitors, watchlist target flags, daily spoken almanac briefing, voice follow-ups, Flock Radio, and shareable field notes with rich previews.
- It closes the loop across every connector: Pinecone retrieves and remembers, Deepgram listens and speaks on its own Sprite, Box archives and feeds notes back, OpenGateway runs the flock, Gemini embeds three modalities, and WorkOS gives each observer a personal yard.
- It ships evidence: 59 unit tests, 34 passing live checks, a golden-flight evaluation suite at 5/5 with 100% citation coverage and 37.8s average flight time, measured retrieval accuracy, and SHA-256 verification of archived Box files.

## Bird corpus

50 North American species with Wikipedia extracts and 93 short field recordings from Wikimedia Commons / Xeno-canto (trimmed to 20s MP3 with attribution kept in metadata). Rebuild with:

```bash
node scripts/build_birds.mjs          # requires GOOGLE_AI_API_KEY + ffmpeg
```

Outputs `data/birds/corpus.json`, `data/birds/species.json`, and assets under `src/client/public/birds/`.

## API

- `GET /api/health` — connectors, indexes, model, corpus size
- `GET /api/proof` — sanitized runtime proof: active connectors, zero raw keys in env, indexes, corpus counts, retrieval signals
- `GET /api/demo` — signature demo field note + audio
- `GET /api/birds/species` — species index
- `POST /api/birds/search` — inspect field-guide retrieval (`query`, `audioBase64`, and/or `imageBase64`)
- `POST /api/birds/ingest` — idempotent corpus upsert into Pinecone
- `POST /api/runs` — start a flight (`question`, optional `audioBase64` + `audioMime`, or `demo: true`)
- `GET /api/runs/:id` — run state, traces, sources, answer
- `GET /f/:id` — shareable field-note page with Open Graph and Twitter preview tags
- `GET /api/runs/:id/events` — SSE live flight
- `POST /api/memory/search` — inspect the flock's Pinecone memory
- `POST /api/transcribe` — Deepgram STT for voice notes
- `POST /api/speak` — Deepgram TTS for the field note
- `POST /api/briefing` — daily spoken briefing from the yard almanac, watchlist, Box notes, and Pinecone memories (Deepgram TTS)
- `POST /api/runs/:id/radio` — four-voice Flock Radio debate from the run's strongest traces (Deepgram TTS on the voice Sprite)
- `POST /api/runs/:id/ask` — text or voice follow-up answered from the field note and spoken back (Deepgram STT + TTS)
- `GET /api/yard` — yard almanac: species remembered, first-seen dates, repeat visits, and timeline for the active yard
- `GET /api/watchlist` — current watchlist targets plus all 50 species available to watch
- `POST /api/watchlist` — add or remove a target species for the active yard (`speciesKey`, `watched`)
- `GET /api/box/journal` — list archived Box field notes, photos, and recordings

## Local development

Requires Node.js 22+.

```bash
npm install
cp .env.example .env
# Set OPENAI_BASE_URL / OPENAI_API_KEY / OPENAI_MODEL (any OpenAI-compatible provider),
# GOOGLE_AI_API_KEY (Gemini embeddings), PINECONE_API_KEY, optional DEEPGRAM_API_KEY.
npm run dev
```

## Deploy to a Sprite

Create a Sprite and add connectors in the Fly dashboard: **Pinecone**, **Deepgram**, a **Custom API** connector for your OpenAI-compatible LLM, and a **Custom API** connector for Gemini embeddings. Grant the Sprite access, then set the connector gateway URLs as env vars (`PINECONE_GATEWAY_URL`, `DEEPGRAM_GATEWAY_URL`, `OPENAI_GATEWAY_URL`, `GEMINI_EMBED_GATEWAY_URL`). No raw provider keys live on the Sprite.

```bash
export SPRITE=murmuration
./scripts/deploy.sh
```

## Hackmas submission copy

**One-liner:** Murmuration is a backyard-birding agent on a Fly Sprite: three agents identify birds from a description or recording using a Pinecone field guide (hosted hybrid search + Gemini multimodal audio vectors + rerank) and a shared Pinecone memory that keeps their disagreement.

**Short post:**

> I built Murmuration for @flydotio Hackmas: describe a bird or drop in a recording, and three agents identify it using @pinecone as both the field guide and their shared memory. BM25 + hosted embeddings + Gemini multimodal audio vectors + rerank, with @DeepgramAI voice and every field note archived to @Box. Runs on a Sprite with zero raw keys. [demo link]

## Demo script (about 60 seconds)

1. Open the live Sprite and hit **Fly the demo** (Northern Cardinal description + real recording + photo).
2. Point out the species card: Northern Cardinal, confidence, recording credit, Wikipedia link.
3. Open **Pinecone memory & field guide** and show per-signal ranks on the candidates (BM25, hosted semantic, Gemini text, audio vector, rerank).
4. Switch to the flight log: Scout's field-mark case, Skeptic's confusion species, Weaver's habitat/memory note, and the cross-examination challenges.
5. Show the preserved disagreement and citations in the field note.
6. Ask a second flight (e.g., chickadee `fee-bee` description) to show earlier yard traces recalled from Pinecone.
7. Press **Voice field note**, say a bird description, and let Deepgram transcribe it, run the flock, and read the finished field note aloud hands-free.
8. Press **Hear yard briefing** to hear a spoken summary built from Box notes and Pinecone memories.
