# Live verification

Generated 2026-12-29T16:35:10.538Z against https://murmuration-cak42.sprites.app

**Checks: 23/23 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| proof endpoint | pass | generatedAt=2026-12-29T16:35:14.412Z |
| zero raw provider keys in Sprite env | pass | rawKeysInEnv=[] |
| all six connectors on | pass | {"pinecone":true,"deepgram":true,"box":true,"openGateway":true,"geminiEmbeddings":true,"workos":true} |
| corpus loaded | pass | species=50, audio=93, photos=49 |
| WorkOS AuthKit configured | pass | configured=true, user=signed out |
| WorkOS sign-in redirect | pass | status=302 |
| text retrieval top-1 accuracy | pass | 7/8 |
| text retrieval top-3 accuracy | pass | 8/8 |
| audio retrieval top-3 | pass | Northern cardinal, American redstart, Indigo bunting |
| photo retrieval top-1 | pass | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| multimodal retrieval top-1 | pass | {"semantic":3,"lexical":2,"gemini":1,"audio":1,"image":1,"rerank":1} |
| Deepgram speech synthesis | pass | status=200, bytes=23328 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=193824 |
| demo flight completes | pass | 96s, species=Northern cardinal, confidence=0.93 |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=33ab2735a94578fc |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 1916 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 2211 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 1182 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 1788 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 1284 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 1541 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1870 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 2055 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| audio | Northern cardinal | yes | yes | 3974 ms | Northern cardinal, American redstart, Indigo bunting |
| photo | Northern cardinal | yes | yes | 2951 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| multimodal | Northern cardinal | yes | yes | 5162 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 96s
- Species: Northern cardinal at 93% confidence
- Traces: 21, citations: 3, alternatives: 4, disagreements: 3
- Box archive verified: true, files: 3, note SHA-256: 33ab2735a94578fc12cf31a32ebb0d376757d8352759613652ae153995d9f6e8
- Stats: {"pineconeReads":62,"pineconeWrites":32,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
