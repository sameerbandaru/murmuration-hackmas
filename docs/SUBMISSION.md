# Hackmas submission pack

## Links

- Live demo: https://murmuration-cak42.sprites.app
- Source: https://github.com/sameerbandaru/murmuration-hackmas
- Verification: [docs/VERIFICATION.md](VERIFICATION.md)
- Architecture: [docs/architecture.svg](architecture.svg)

## One-liner

Murmuration is a backyard-birding agent on a Fly Sprite: describe a bird, drop in a recording, or add a photo, and three agents identify it with a Pinecone field guide and a shared Pinecone memory that keeps their disagreement.

## Short description for the form

Murmuration runs on two Fly Sprites with six live Sprites connectors and zero raw provider keys. The main Sprite runs retrieval, agents, Box, and WorkOS. A dedicated `murmuration-voice` Sprite runs only Deepgram speech work and is reached through a service grant. Pinecone serves as both the field guide and the flock's memory: one index runs hosted hybrid search with BM25 and `llama-text-embed-v2`, a second stores Gemini Embedding 2 vectors for 50 species texts, 93 recordings, and 49 photos, and a third keeps source-linked agent traces and yard memories. Scout, Skeptic, and Weaver cross-examine each other through hybrid search and rerank, then leave a cited field note with alternatives and preserved disagreement. Deepgram transcribes hands-free voice field notes, reads the field note aloud, speaks a yard briefing built from Box notes and Pinecone memories, and performs Flock Radio, a four-voice audio debate between the agents. Box archives every field note, photo, and recording, verifies each upload with SHA-256, and feeds earlier notes back into new flights. WorkOS AuthKit sign-in gives each observer a personal yard memory.

## Post copy

> I built Murmuration for @flydotio Hackmas: describe a bird, drop in a recording, or add a photo, and three agents identify it using @pinecone as both the field guide and their shared memory. Hosted hybrid search, Gemini multimodal text/audio/photo vectors, and rerank feed a flock that argues through Pinecone memory and keeps its disagreement. @DeepgramAI runs on its own voice Sprite: tap Voice field note for a hands-free identify-and-read-back loop, hear a four-voice Flock Radio debate between Scout, Skeptic, Weaver, and the editor, and play a yard briefing built from @Box journal notes, where every field note, photo, and recording is archived and hash-verified. @WorkOS sign-in keeps your own yard memory. Two Sprites, six live connectors, zero raw keys. [live link]

## 60-second video script

1. Open the landing page. Point out the signature demo with the cardinal description, photo, and recording.
2. Click **Fly the demo**. While it runs, show the three agent cards and the Pinecone read and write counters.
3. Open **Pinecone memory and field guide**. Search a bird and show the per-signal ranks: BM25, hosted semantic, Gemini text, audio vector, photo vector, and rerank.
4. Open the completed field note. Show the species card, recording credit, confidence, alternatives, kept disagreement, and the **Archived to Box** block with the verified SHA-256 badge. The note appears while Box archival is still finishing, then the verified archive block fills in.
5. Open the **Proof** tab. Show six connectors connected and zero raw keys in the Sprite environment.
6. Click **Hear today's briefing** on the landing page. Let Deepgram read the daily almanac briefing: first sightings, repeat visitors, watchlist hits, Box notes, and Pinecone memories, with highlight chips beside the transcript.
7. Press **Voice field note**, speak a bird description, and let Deepgram transcribe it, run the flock, and read the finished note aloud hands-free.
8. In the field note, ask a follow-up by voice, such as "How is this different from a cedar waxwing?" Deepgram transcribes the question, the editor answers from the note, and Deepgram speaks the reply.
9. Press **Hear the flock debate** to play Flock Radio, where Scout, Skeptic, Weaver, and the editor speak with four Deepgram voices from the dedicated voice Sprite.
10. Add a target species in **Yard watchlist**, run a matching flight, and show the **Watchlist target spotted** badge.
11. Press **Copy link** to copy the field note permalink with its species title, confidence, summary, and photo preview.
12. Toggle **Ugly sweater** in the top bar for the holiday mode.

## Reply to the Deepgram judge post

> Built Murmuration for @flydotio Hackmas with @DeepgramAI: tap Voice field note, describe the bird out loud, and the flock identifies it and reads the cited field note back. Deepgram also voices a yard briefing built from Box notes and Pinecone memories. Six live connectors, zero raw keys on the Sprite. [live link]
