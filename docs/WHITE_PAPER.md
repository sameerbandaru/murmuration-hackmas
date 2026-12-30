# Murmuration: a backyard-birding flock across two Fly Sprites

## Problem

Bird identification tools usually return one confident name from a single model or a single search index. They hide why a species was chosen, forget what the observer saw last week, and lose useful doubt when two similar species remain possible. A personal field companion should show its evidence, keep its uncertainty, and remember the yard.

## Design

Murmuration runs as a web app on Fly Sprites. A visitor describes a bird, uploads a recording, attaches a photo, or records a voice note. Three agents then work over a curated field guide and a shared memory before an editor writes a cited field note. Speech runs on a second Sprite so the voice path can wake, fail, and scale on its own.

The design has four parts:

1. **A multimodal field guide in Pinecone.** One index uses hosted hybrid search, combining BM25 full-text and `llama-text-embed-v2` embeddings with reciprocal rank fusion. A second index stores Gemini Embedding 2 vectors for species text, bird recordings, and reference photos. A shared reranker scores the top candidates. The app blends the rerank score with retrieval consensus so a species that leads every Pinecone signal is not dropped by one noisy rerank result.
2. **A shared working memory in Pinecone.** Scout, Skeptic, and Weaver write atomic, source-linked traces to a memory index. They then query the same memory with hybrid semantic and full-text search and respond to another agent's trace. The editor preserves disagreements instead of forcing a single voice.
3. **A personal yard, almanac, and watchlist.** Anonymous flights use the shared `yard` namespace. Signed-in WorkOS users get their own `yard-<user>` namespace. Earlier Box field notes are read back into new flights, so a new observation can build on the last one. The yard almanac aggregates completed flights into a life list with first-seen dates and repeat visits. Each new field note marks whether the bird is new to the yard or the second, third, or later sighting, and Flock Radio announces the same milestone. Observers can also name target species on a watchlist. Signed-in observers keep a personal watchlist while anonymous flights share the yard watchlist. Every flight receives the targets in its agent context, a matching identification shows a watchlist badge, and Flock Radio announces the hit.
4. **Voice on a second Sprite and archive in Box.** A dedicated `murmuration-voice` Sprite runs only Deepgram speech work and is reachable from the main Sprite through a service grant. It transcribes hands-free voice field notes, reads the finished field note aloud, voices the daily yard almanac briefing, compiles Flock Radio, a four-voice audio debate between Scout, Skeptic, Weaver, and the editor, and powers voice follow-ups: the observer asks a question out loud, Deepgram transcribes it, the editor answers from the field note and traces, and Deepgram speaks the answer. The daily briefing reads the date and yard totals, calls out first sightings and repeat visitors, celebrates watchlist hits, names a target to watch for when none were seen, and pulls supporting context from Box notes and Pinecone memories. Box stores the Markdown field note, species photo, and recording, and each uploaded file is downloaded back and checked with SHA-256.

## Connector boundaries

Every provider credential lives in a Fly Sprites connector. The Sprite process environment contains no raw provider keys, which `/api/proof` reports live. The six connectors are Pinecone, Deepgram, Box, OpenGateway (OpenAI-compatible models), Gemini Embedding 2, and WorkOS. Deepgram is isolated on the second Sprite so speech workloads and the main reasoning workload can sleep, wake, and fail independently.

The interface is built for voice-first use and keyboard or screen-reader use. It provides a skip link, a polite live region for flight status, explicit labels for search, follow-up, and watchlist controls, visible focus rings, and a reduced-motion mode that disables snow and lights. A web manifest, PNG and SVG icons, and a small service worker make the app installable on a phone home screen, launch standalone, and keep a cached shell when offline. API calls always stay live.

## Evaluation

`scripts/verify_live.mjs` runs checks against the deployed Sprites and writes [VERIFICATION.md](VERIFICATION.md) and [verification.json](verification.json). The latest run passes 35 of 35 checks.

Retrieval benchmark results from that run:

| Query type | Cases | Top 1 | Top 3 |
| --- | ---: | ---: | ---: |
| Written field notes | 12 | 11 | 12 |
| Recordings | 5 | 5 | 5 |
| Photos | 5 | 5 | 5 |
| Combined text + recording + photo | 1 | 1 | 1 |

The 12 written cases include eight common backyard birds and four additional species. Each recording and photo case uses a held reference asset from the corpus. Latency is about one to three seconds per search and about four to six seconds for a combined multimodal search.

The demo flight in the same run identified Northern cardinal at 93% confidence in 30 seconds with 21 traces, 3 citations, 2 alternatives, 3 disagreements, a watchlist target flag, and 3 Box files verified by SHA-256. The field note was published 3.9 seconds before Box archival completed, so the observer can read it while the archive catches up. Disabling hidden reasoning for the structured agent calls was the largest latency win: the same prompts fell from 15 to 25 seconds per agent to 3 to 8 seconds, and the full flight fell from minutes to under 50 seconds. A separate golden-flight suite (`scripts/eval_flights.mjs --live`) runs five fixed birding cases and scores identification accuracy, point citation coverage, disagreement quality, Box verification, and latency over time. The latest live run passed 5/5 cases with 100% accuracy, 100% citation coverage, 100% disagreement quality, all three agents in every case, verified Box archives in every case, and 37.8s average flight time, down from 40.8s in the first run. Each completed field note also has a permalink at `/f/<run>` with Open Graph and Twitter card metadata, so a shared link carries the species name, confidence, summary, and photo. Unit tests cover connector transport, archive output, source matching, identification helpers, JSON extraction, reasoning-off requests, timeouts and fallbacks, session signing and expiry, schema defaults, yard almanac aggregation, watchlist persistence and matching, daily briefing highlights and prompts, follow-up prompts, share metadata escaping, and retrieval ranking.

## Limitations

- The guide covers 50 common North American species, not every species.
- Audio-only search uses Gemini Embedding 2 similarity and is weaker than text on arbitrary recordings. The signature demo combines text, audio, and photo signals.
- Typical flights take 30 to 60 seconds. A slow model call falls back to the second model after 22 seconds, and the landing page opens the latest completed field note instantly while a new flight runs.
- The Box journal folder is shared per Sprite even when a user signs in. Personal isolation applies to Pinecone yard memory.
- Uploaded audio and images remain in the Sprite uploads folder until an operator removes them.
- The field note is decision support for a person. It is not a substitute for expert review.

## Reproduce

```bash
npm test
node scripts/verify_live.mjs --with-flight
```

The corpus can be rebuilt with `node scripts/build_birds.mjs`, refreshed with `node scripts/refresh_bird_texts.mjs`, and extended with photo vectors through `node scripts/add_bird_images.mjs`.
