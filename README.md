# Murmuration

**Don’t ask one agent. Release a flock.**

Murmuration is a personal research agent that runs on a [Fly Sprite](https://fly.io/sprites). Three investigators explore your sources in parallel, write atomic findings into [Pinecone](https://www.pinecone.io/), query one another’s work through hybrid search, and preserve their disagreements in a cited final field note.

**Live demo:** [https://murmuration-cak42.sprites.app](https://murmuration-cak42.sprites.app)  
**Public service URL:** [https://http--murmuration--default--panja.sprites.app](https://http--murmuration--default--panja.sprites.app)  
**Source:** [github.com/sameerbandaru/murmuration-hackmas](https://github.com/sameerbandaru/murmuration-hackmas)

Built for [Fly.io Hackmas](https://fly.io/hackmas/), December 2026.

## Why this is not another RAG demo

Pinecone is the flock’s **shared working memory**, not a folder of chunks behind a chat box.

- Every agent writes atomic, source-linked traces into a Pinecone Documents API index.
- Agents retrieve each other’s traces with **hosted embeddings + BM25 full-text search**, fused by Pinecone RRF.
- Metadata filters separate one flight from another while preserving a personal memory across flights.
- A second round of agents challenges or extends the traces they retrieve.
- Pinecone reranking selects the evidence for the final synthesis.
- The UI exposes fused scores and per-signal ranks so the retrieval layer is inspectable.
- The Pinecone API key stays outside the Sprite in a **Sprites connector**; the app only knows the gateway URL.

## The flight

1. **Recall** — hybrid search finds relevant traces from earlier flights.
2. **Investigate** — Scout, Skeptic, and Weaver work in parallel over your URLs and personal notes.
3. **Remember** — each finding is written to Pinecone with source IDs, confidence, agent, run, and parent metadata.
4. **Cross-examine** — each agent queries the shared Pinecone memory and responds to another agent’s trace.
5. **Synthesize** — Pinecone reranks the traces; the final note includes citations, confidence, and unresolved disagreement.

## Architecture

```text
Browser (React + canvas boids)
        │
        ▼
Fly Sprite · Hono server · persistent run history
        │
        ├── Gemini (structured agent calls, with model fallbacks)
        │
        └── Sprites connector gateway
                    │
                    ▼
              Pinecone
       Documents API · hybrid RRF · rerank
```

The Sprite runs the web app and agent orchestration. Pinecone stores the long-term memory. The connector holds the Pinecone credential outside the Sprite.

## Local development

Requires Node.js 22+.

```bash
npm install
cp .env.example .env
# Set GOOGLE_AI_API_KEY and either PINECONE_API_KEY or PINECONE_GATEWAY_URL.
npm run dev
```

- Web UI: `http://localhost:5173`
- API: `http://localhost:8080`

For a production-style local run:

```bash
npm run build
PORT=8080 npm start
```

## Deploy to a Sprite

Create a Sprite, then add the Pinecone connector in the Fly dashboard. Grant the Sprite access. The app expects the connector gateway URL in `PINECONE_GATEWAY_URL`.

```bash
export SPRITE=murmuration
export GOOGLE_AI_API_KEY=...       # your model key
export PINECONE_GATEWAY_URL=...    # from the Pinecone connector
./scripts/deploy.sh
```

The deploy script builds the UI, uploads the app, registers the `http` service on port 8080, and makes the Sprite URL public. It does not contain or upload a Fly token.

## API

- `GET /api/health` — connector, index, namespace, and model status
- `GET /api/demo` — the signature demo question and sources
- `POST /api/runs` — start a flight with `question`, optional `urls`, `notes`, or `demo`
- `GET /api/runs/:id` — run state, traces, and answer
- `GET /api/runs/:id/events` — server-sent events for the live flight
- `POST /api/memory/search` — inspect Pinecone hybrid memory directly

## Hackmas submission copy

**One-liner:** Murmuration is a personal research agent on a Fly Sprite that uses Pinecone as a shared, hybrid-search memory for a flock of agents that investigate, challenge, and remember.

**Short post:**

> I built Murmuration for @flydotio Hackmas: three agents investigate in parallel on a Sprite, write findings to @pinecone, then query and challenge each other through hybrid search. The result is a cited answer that keeps the disagreement. Pinecone is the flock’s memory, not just a RAG backend. [demo link]

## Demo script (about 60 seconds)

1. Open the live Sprite and choose **Fly the demo**.
2. Point out the three agents working in parallel and the Pinecone read/write counters.
3. Open a trace to show source-linked findings and cross-agent challenges.
4. Switch to **Pinecone memory** and search `local rules` to show semantic and lexical ranks side by side.
5. Finish on the cited field note and the preserved disagreement.
6. Ask a follow-up flight to show that earlier traces are recalled from Pinecone.

## Notes

- No API keys are committed. `.env` and local run data are ignored.
- The Pinecone connector is the intended production path; direct API-key mode exists for local development.
- Model calls have retries and fallback models so a busy model does not erase a completed flight.