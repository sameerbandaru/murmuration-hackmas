# Murmuration: a backyard-birding flock across two Fly Sprites

## Problem

Bird identification tools usually return one confident name from a single model or a single search index. They hide why a species was chosen, forget what the observer saw last week, and lose useful doubt when two similar species remain possible. A personal field companion should show its evidence, keep its uncertainty, and remember the yard.

## Design

Murmuration runs as a web app on Fly Sprites. A visitor describes a bird, uploads a recording, attaches a photo, or records a voice note. Three agents then work over a curated field guide and a shared memory before an editor writes a cited field note. Speech runs on a second Sprite so the voice path can wake, fail, and scale on its own.

The design has four parts:

1. **A multimodal field guide in Pinecone.** One index uses hosted hybrid search, combining BM25 full-text and `llama-text-embed-v2` embeddings with reciprocal rank fusion. A second index stores Gemini Embedding 2 vectors for species text, bird recordings, and reference photos. A shared reranker scores the top candidates. The app blends the rerank score with retrieval consensus so a species that leads every Pinecone signal is not dropped by one noisy rerank result.
2. **A shared working memory in Pinecone.** Scout, Skeptic, and Weaver write atomic, source-linked traces to a memory index. They then query the same memory with hybrid semantic and full-text search and respond to another agent's trace. The editor preserves disagreements instead of forcing a single voice.
3. **A personal yard.** Anonymous flights use the shared `yard` namespace. Signed-in WorkOS users get their own `yard-<user>` namespace. Earlier Box field notes are read back into new flights, so a new observation can build on the last one.
4. **Voice on a second Sprite and archive in Box.** A dedicated `murmuration-voice` Sprite holds only the Deepgram connector and is reachable from the main Sprite through a service grant. It transcribes hands-free voice field notes, reads the finished field note aloud, voices a yard briefing built from Box notes and Pinecone memories, and compiles Flock Radio, a four-voice audio debate between Scout, Skeptic, Weaver, and the editor. Box stores the Markdown field note, species photo, and recording, and each uploaded file is downloaded back and checked with SHA-256.

## Connector boundaries

Every provider credential lives in a Fly Sprites connector. The Sprite process environment contains no raw provider keys, which `/api/proof` reports live. The six connectors are Pinecone, Deepgram, Box, OpenGateway (OpenAI-compatible models), Gemini Embedding 2, and WorkOS. Deepgram is isolated on the second Sprite so speech workloads and the main reasoning workload can sleep, wake, and fail independently.

## Evaluation

`scripts/verify_live.mjs` runs checks against the deployed Sprites and writes [VERIFICATION.md](VERIFICATION.md) and [verification.json](verification.json). The latest run passes 27 of 27 checks.

Retrieval benchmark results from that run:

| Query type | Cases | Top 1 | Top 3 |
| --- | ---: | ---: | ---: |
| Written field notes | 12 | 11 | 12 |
| Recordings | 5 | 5 | 5 |
| Photos | 5 | 5 | 5 |
| Combined text + recording + photo | 1 | 1 | 1 |

The 12 written cases include eight common backyard birds and four additional species. Each recording and photo case uses a held reference asset from the corpus. Latency is about one to three seconds per search and about four to six seconds for a combined multimodal search.

The demo flight in the same run identified Northern cardinal at 94% confidence in 89 seconds with 21 traces, 6 citations, 5 alternatives, 3 disagreements, and 3 Box files verified by SHA-256. Unit tests cover connector transport, archive output, source matching, identification helpers, JSON extraction, session signing and expiry, schema defaults, and retrieval ranking.

## Limitations

- The guide covers 50 common North American species, not every species.
- Audio-only search uses Gemini Embedding 2 similarity and is weaker than text on arbitrary recordings. The signature demo combines text, audio, and photo signals.
- Model latency varies, so flights take roughly 80 to 130 seconds. The landing page opens the latest completed field note instantly while a new flight runs.
- The Box journal folder is shared per Sprite even when a user signs in. Personal isolation applies to Pinecone yard memory.
- Uploaded audio and images remain in the Sprite uploads folder until an operator removes them.
- The field note is decision support for a person. It is not a substitute for expert review.

## Reproduce

```bash
npm test
node scripts/verify_live.mjs --with-flight
```

The corpus can be rebuilt with `node scripts/build_birds.mjs`, refreshed with `node scripts/refresh_bird_texts.mjs`, and extended with photo vectors through `node scripts/add_bird_images.mjs`.
