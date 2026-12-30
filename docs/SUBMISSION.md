# Hackmas submission pack

## Links

- Live demo: https://murmuration-cak42.sprites.app
- Source: https://github.com/sameerbandaru/murmuration-hackmas
- Example shareable field note: https://murmuration-cak42.sprites.app/f/run_LT3WQ6mfta
- Runtime proof: https://murmuration-cak42.sprites.app/api/proof
- Verification: [docs/VERIFICATION.md](VERIFICATION.md)
- Golden-flight evaluation: [docs/EVALS.md](EVALS.md)
- Design paper: [docs/WHITE_PAPER.md](WHITE_PAPER.md)
- Architecture: [docs/architecture.svg](architecture.svg)
- Submission form: https://docs.google.com/forms/d/e/1FAIpQLSfyfa0GMCBakU0rt54H54aFKYaVroS7R0yL96fNtbItREuRxg/viewform

## Deadline and requirements

- Form deadline: 11:59 PM Pacific on Friday, January 1, which is 1:29 PM IST on Saturday, January 2.
- The agent must run on a Fly.io Sprite and use at least one Sprites connector.
- The form requires your name, email, agent name, short description, connectors used, public code link, public demo link, and the public post URL where you tagged @flydotio.
- The post can be on X, Bluesky, LinkedIn, or Reddit. A short video demo is recommended.

## Form field answers

### Your name

Sameer Bandaru

### Email address

sameerbandaru007@gmail.com

### The email on your Fly.io account, if it's different from the one above

Leave blank unless the Fly.io account uses a different email.

### What is your agent called?

Murmuration

### What does your agent do? A sentence or two is perfect.

Murmuration is a personal backyard-birding agent on Fly Sprites. Describe, record, or photograph a bird and three agents identify it with a Pinecone field guide and shared memory, then keep a cited field note, yard almanac, watchlist, and spoken briefing, with Deepgram for voice notes, follow-ups, Flock Radio, and audio, Box for hash-verified archives, and WorkOS for personal yards.

### Which Sprites connector (or connectors) did you use?

Pinecone, Deepgram, Box, WorkOS, plus Custom API connectors for OpenGateway (DeepSeek v4.1 Flash) and Gemini Embedding 2.

### Link to your code (public github repo)

https://github.com/sameerbandaru/murmuration-hackmas

### Link to your demo (tell your agent to make the url public)

https://murmuration-cak42.sprites.app

### Link to your post on X, Bluesky, LinkedIn, or Reddit (the one where you tagged @flydotio)

Paste the public post URL after publishing. The post must tag @flydotio and include the demo link.

### Is there anything else you'd like the judges to know?

Murmuration runs on two Fly Sprites with six live Sprites connectors and zero raw provider keys. The main Sprite runs retrieval, agents, Box, and WorkOS, while a dedicated voice Sprite runs only Deepgram speech work behind a service grant. Pinecone serves as both the field guide and the flock's memory: hosted hybrid search with BM25 and llama-text-embed-v2, a second index with Gemini Embedding 2 vectors for 50 species texts, 93 recordings, and 49 photos, and a third index for source-linked agent traces and yard memories. Evidence is in the repo: 35 of 35 live checks, 59 unit tests, and a golden-flight suite at 5 of 5 with 100% citation coverage and 37.8s average flight time. The latest demo flight identified Northern cardinal at 93% confidence in 30 seconds and streamed the field note 3.9 seconds before Box archival finished. Example shareable field note: https://murmuration-cak42.sprites.app/f/run_LT3WQ6mfta

## One-liner

Murmuration is a personal backyard-birding agent on two Fly Sprites: describe, record, or photograph a bird, and three agents identify it with a Pinecone field guide and shared memory, then keep a yard almanac, watchlist, and spoken briefing that remember every sighting.

## Extended description

Murmuration runs on two Fly Sprites with six live Sprites connectors and zero raw provider keys. The main Sprite runs retrieval, agents, Box, and WorkOS. A dedicated `murmuration-voice` Sprite runs only Deepgram speech work and is reached through a service grant. Pinecone serves as both the field guide and the flock's memory: one index runs hosted hybrid search with BM25 and `llama-text-embed-v2`, a second stores Gemini Embedding 2 vectors for 50 species texts, 93 recordings, and 49 photos, and a third keeps source-linked agent traces and yard memories. Scout, Skeptic, and Weaver cross-examine each other through hybrid search and rerank, then leave a cited field note with alternatives and preserved disagreement. Deepgram transcribes hands-free voice field notes and voice follow-up questions, reads the field note and answers aloud, performs Flock Radio with four Aura-2 voices, and voices a daily yard almanac briefing. The almanac tracks first sightings and repeat visitors, the watchlist flags target species, and a field note appears before Box archival finishes. Box archives every field note, photo, and recording, verifies each upload with SHA-256, and feeds earlier notes back into new flights. WorkOS AuthKit sign-in gives each observer a personal yard memory, almanac, and watchlist. Every field note has a shareable permalink with rich previews. The interface supports keyboard and screen-reader use, reduced motion, and installs to a phone home screen. Live verification passes 35 of 35 checks, unit tests pass 59 of 59, and the golden-flight suite passes 5 of 5 cases with 100% citation coverage and 37.8s average flight time.

## Post copy

### Short version for X, 280 characters

> Built Murmuration for @flydotio Hackmas: three agents identify birds using @pinecone field guide + memory, @DeepgramAI voices notes, follow-ups, and Flock Radio, @Box verifies archives, and @WorkOS keeps your yard. Two Sprites, zero raw keys. https://murmuration-cak42.sprites.app

### Longer version for Bluesky, LinkedIn, or Reddit

> I built Murmuration for @flydotio Hackmas: describe, record, or photograph a bird, and three agents identify it using @pinecone as both field guide and shared memory. Hosted hybrid search, Gemini multimodal vectors, and rerank feed a flock that argues through Pinecone memory and keeps its disagreement. @DeepgramAI runs on its own voice Sprite for hands-free voice field notes, spoken follow-up questions, four-voice Flock Radio, and a daily yard almanac briefing. The almanac tracks first sightings and repeat visits, a watchlist flags target species, @Box archives and hash-verifies every note, photo, and recording, and @WorkOS sign-in keeps your own yard memory. Two Sprites, six live connectors, zero raw keys. https://murmuration-cak42.sprites.app

## Reply to the Deepgram judge post

> Built Murmuration for @flydotio Hackmas with @DeepgramAI: tap Voice field note, describe the bird out loud, and the flock identifies it and reads the cited field note back. Ask a follow-up by voice and hear the editor answer, play a four-voice Flock Radio debate, and hear a daily yard almanac briefing built from first sightings, repeat visitors, watchlist hits, @Box notes, and Pinecone memories. Two Sprites, six live connectors, zero raw keys. https://murmuration-cak42.sprites.app

## 60-second video script

1. Open the landing page. Point out the signature demo, the Yard watchlist, the Daily yard briefing, and the Yard almanac.
2. Click **Fly the demo**. Show the three agent cards and Pinecone counters. The field note appears while Box archival is still finishing, then the verified archive block fills in.
3. Open **Pinecone memory and field guide**. Search a bird and show the per-signal ranks: BM25, hosted semantic, Gemini text, audio vector, photo vector, and rerank.
4. Open the **Proof** tab. Show six connectors connected and zero raw keys in the Sprite environment.
5. Back on the landing page, click **Hear today's briefing**. Let Deepgram read the daily almanac briefing with first sightings, repeat visitors, watchlist hits, and highlight chips.
6. In the field note, ask a follow-up by voice, such as "How is this different from a cedar waxwing?" Deepgram transcribes the question, the editor answers, and Deepgram speaks the reply.
7. Press **Hear the flock debate** to play four-voice Flock Radio, then press **Copy link** to show the shareable field note with its rich preview.
8. If time remains, press **Voice field note** for the hands-free identify-and-read-back loop and toggle **Ugly sweater**.

## Submission checklist

- [ ] Code repo is public and matches the latest pushed commit.
- [ ] Live demo URL opens without sign-in for the main flows.
- [ ] Public post is live on X, Bluesky, LinkedIn, or Reddit, tags @flydotio, and includes the demo link.
- [ ] Post URL is pasted into the form.
- [ ] Form has all required fields, including connectors and both links.
- [ ] Form submitted before 11:59 PM Pacific on January 1.

## Verification snapshot

- 35 of 35 live checks pass
- 59 unit tests pass across 10 files
- Golden flights: 5 of 5 with 100% identification, citation coverage, and disagreement quality, 37.8s average
- Latest demo flight: Northern cardinal, 93% confidence, 30 seconds, 21 traces, 3 citations, 2 alternatives, 3 kept disagreements, watchlist target flagged, 3 Box files verified, field note streamed 3.9 seconds before archive completion
- Six live connectors on two Fly Sprites, zero raw provider keys
