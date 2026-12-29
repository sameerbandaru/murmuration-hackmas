# Live verification

Generated 2026-12-29T10:38:38.829Z against https://murmuration-cak42.sprites.app

**Checks: 21/21 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| proof endpoint | pass | generatedAt=2026-12-29T10:38:42.249Z |
| zero raw provider keys in Sprite env | pass | rawKeysInEnv=[] |
| all five connectors on | pass | {"pinecone":true,"deepgram":true,"box":true,"openGateway":true,"geminiEmbeddings":true} |
| corpus loaded | pass | species=50, audio=93, photos=49 |
| text retrieval top-1 accuracy | pass | 7/8 |
| text retrieval top-3 accuracy | pass | 8/8 |
| audio retrieval top-3 | pass | Northern cardinal, American redstart, Indigo bunting |
| photo retrieval top-1 | pass | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| multimodal retrieval top-1 | pass | {"semantic":3,"lexical":2,"gemini":1,"audio":1,"image":1,"rerank":1} |
| Deepgram speech synthesis | pass | status=200, bytes=24768 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=194976 |
| demo flight completes | pass | 79s, species=Northern cardinal, confidence=0.9 |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=766f0750a2012347 |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 1561 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 1378 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 1261 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 1216 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 1200 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 1250 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1191 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 1252 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| audio | Northern cardinal | yes | yes | 1780 ms | Northern cardinal, American redstart, Indigo bunting |
| photo | Northern cardinal | yes | yes | 1592 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| multimodal | Northern cardinal | yes | yes | 3211 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 79s
- Species: Northern cardinal at 90% confidence
- Traces: 21, citations: 6, alternatives: 5, disagreements: 3
- Box archive verified: true, files: 3, note SHA-256: 766f0750a20123471d2fa3ef7226e99cb9bd5609675ea01368fe7bca95b919a2
- Stats: {"pineconeReads":38,"pineconeWrites":32,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
