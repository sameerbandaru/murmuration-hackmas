# Hackmas submission pack

## Links

- Live demo: https://murmuration-cak42.sprites.app
- Source: https://github.com/sameerbandaru/murmuration-hackmas
- Verification: [docs/VERIFICATION.md](VERIFICATION.md)
- Golden-flight evaluation: [docs/EVALS.md](EVALS.md)
- Architecture: [docs/architecture.svg](architecture.svg)

## One-liner

Murmuration is a personal backyard-birding agent on two Fly Sprites: describe, record, or photograph a bird, and three agents identify it with a Pinecone field guide and shared memory, then keep a yard almanac, watchlist, and spoken briefing that remember every sighting.

## Short description for the form

Murmuration runs on two Fly Sprites with six live Sprites connectors and zero raw provider keys. The main Sprite runs retrieval, agents, Box, and WorkOS. A dedicated `murmuration-voice` Sprite runs only Deepgram speech work and is reached through a service grant. Pinecone serves as both the field guide and the flock's memory: one index runs hosted hybrid search with BM25 and `llama-text-embed-v2`, a second stores Gemini Embedding 2 vectors for 50 species texts, 93 recordings, and 49 photos, and a third keeps source-linked agent traces and yard memories. Scout, Skeptic, and Weaver cross-examine each other through hybrid search and rerank, then leave a cited field note with alternatives and preserved disagreement. Deepgram transcribes hands-free voice field notes and voice follow-up questions, reads the field note and answers aloud, performs Flock Radio with four Aura-2 voices, and voices a daily yard almanac briefing. The almanac tracks first sightings and repeat visitors, the watchlist flags target species, and a field note appears before Box archival finishes. Box archives every field note, photo, and recording, verifies each upload with SHA-256, and feeds earlier notes back into new flights. WorkOS AuthKit sign-in gives each observer a personal yard memory, almanac, and watchlist. Every field note has a shareable permalink with rich previews. The interface supports keyboard and screen-reader use, reduced motion, and installs to a phone home screen. Live verification passes 35 of 35 checks, unit tests pass 59 of 59, and the golden-flight suite passes 5 of 5 cases with 100% citation coverage and 37.8s average flight time.

## Post copy

> I built Murmuration for @flydotio Hackmas: describe, record, or photograph a bird, and three agents identify it using @pinecone as both field guide and shared memory. Hosted hybrid search, Gemini multimodal vectors, and rerank feed a flock that argues through Pinecone memory and keeps its disagreement. @DeepgramAI runs on its own voice Sprite for hands-free voice field notes, spoken follow-up questions, four-voice Flock Radio, and a daily yard almanac briefing. The almanac tracks first sightings and repeat visits, a watchlist flags target species, @Box archives and hash-verifies every note, photo, and recording, and @WorkOS sign-in keeps your own yard memory. Two Sprites, six live connectors, zero raw keys. [live link]

## 60-second video script

1. Open the landing page. Point out the signature demo, the Yard watchlist, and the Yard almanac.
2. Click **Fly the demo**. Show the three agent cards and Pinecone counters. The field note appears while Box archival is still finishing, then the verified archive block fills in.
3. Open **Pinecone memory and field guide**. Search a bird and show the per-signal ranks: BM25, hosted semantic, Gemini text, audio vector, photo vector, and rerank.
4. Open the **Proof** tab. Show six connectors connected and zero raw keys in the Sprite environment.
5. Back on the landing page, click **Hear today's briefing**. Let Deepgram read the daily almanac briefing with first sightings, repeat visitors, watchlist hits, and highlight chips.
6. In the field note, ask a follow-up by voice, such as "How is this different from a cedar waxwing?" Deepgram transcribes the question, the editor answers, and Deepgram speaks the reply.
7. Press **Hear the flock debate** to play four-voice Flock Radio, then press **Copy link** to show the shareable field note with its rich preview.
8. If time remains, press **Voice field note** for the hands-free identify-and-read-back loop and toggle **Ugly sweater**.

## Reply to the Deepgram judge post

> Built Murmuration for @flydotio Hackmas with @DeepgramAI: tap Voice field note, describe the bird out loud, and the flock identifies it and reads the cited field note back. Ask a follow-up by voice and hear the editor answer, play a four-voice Flock Radio debate, and hear a daily yard almanac briefing built from first sightings, repeat visitors, watchlist hits, @Box notes, and Pinecone memories. Two Sprites, six live connectors, zero raw keys. [live link]
