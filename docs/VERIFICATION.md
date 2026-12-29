# Live verification

Generated 2026-12-29T23:50:54.515Z against https://murmuration-cak42.sprites.app

**Checks: 33/33 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| proof endpoint | pass | generatedAt=2026-12-29T23:51:01.580Z |
| zero raw provider keys in Sprite env | pass | rawKeysInEnv=[] |
| all six connectors on | pass | {"pinecone":true,"deepgram":true,"box":true,"openGateway":true,"geminiEmbeddings":true,"workos":true} |
| corpus loaded | pass | species=50, audio=93, photos=49 |
| WorkOS AuthKit configured | pass | configured=true, user=signed out |
| WorkOS sign-in redirect | pass | status=302 |
| Voice Sprite reachable through service grant | pass | murmuration-voice at http://voice--murmuration-voice.sprite.internal |
| text retrieval top-1 accuracy | pass | 11/12 |
| text retrieval top-3 accuracy | pass | 12/12 |
| audio retrieval top-1 accuracy | pass | 5/5 |
| audio retrieval top-3 accuracy | pass | 5/5 |
| photo retrieval top-1 accuracy | pass | 5/5 |
| photo retrieval top-3 accuracy | pass | 5/5 |
| multimodal retrieval top-1 | pass | {"semantic":3,"lexical":2,"gemini":1,"audio":1,"image":1,"rerank":1} |
| Deepgram speech synthesis | pass | status=200, bytes=23328 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=168624 |
| yard almanac aggregates first sightings and repeat visits | pass | scope=shared, species=6, sightings=26, top=Northern cardinal x19 |
| shareable field note has rich preview tags | pass | url=/f/run_SuizZESHln, title="Northern cardinal · Murmuration field note" |
| Flock Radio synthesizes multiple voices | pass | segments=5, voices=aura-2-thalia-en, aura-2-orpheus-en, aura-2-asteria-en, aura-2-zeus-en, species=Northern cardinal |
| voice follow-up transcribes, answers, and speaks | pass | heard="How is this different from a cedar waxwing?", answerChars=447, audioBytes=167328 |
| yard watchlist adds and removes target species | pass | scope=shared, probe=Northern cardinal, targets=0 |
| demo flight completes | pass | 37s, species=Northern cardinal, confidence=0.93 |
| field note streams before Box archive completes | pass | answerAt=2026-12-29T23:54:36.968Z, doneAt=2026-12-29T23:54:41.229Z, lag=4.3s |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=08ae2a75bd08cbf8 |
| demo flight flags watchlist target | pass | watchlistHit=Northern cardinal |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 2510 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 3188 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 3357 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 2075 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 1055 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 1602 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1251 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 2114 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| text | American crow | yes | yes | 2333 ms | American crow, Wild turkey, Belted kingfisher |
| text | Mallard | yes | yes | 2575 ms | Mallard, Wood duck, Common grackle |
| text | Ruby-throated hummingbird | yes | yes | 1617 ms | Ruby-throated hummingbird, European starling, American redstart |
| text | Downy woodpecker | yes | yes | 1923 ms | Downy woodpecker, Pileated woodpecker, Hairy woodpecker |
| audio | Northern cardinal | yes | yes | 3123 ms | Northern cardinal, American redstart, Indigo bunting |
| audio | Black-capped chickadee | yes | yes | 1062 ms | Black-capped chickadee, Eastern towhee, Chipping sparrow |
| audio | Blue jay | yes | yes | 2965 ms | Blue jay, Common grackle, Downy woodpecker |
| audio | American robin | yes | yes | 1291 ms | American robin, Carolina wren, European starling |
| audio | American goldfinch | yes | yes | 850 ms | American goldfinch, House wren, Song sparrow |
| photo | Northern cardinal | yes | yes | 1454 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| photo | Blue jay | yes | yes | 1306 ms | Blue jay, Eastern bluebird, White-breasted nuthatch |
| photo | Black-capped chickadee | yes | yes | 1496 ms | Black-capped chickadee, Tufted titmouse, Downy woodpecker |
| photo | American robin | yes | yes | 1100 ms | American robin, Baltimore oriole, American redstart |
| photo | American goldfinch | yes | yes | 1097 ms | American goldfinch, Baltimore oriole, Cedar waxwing |
| multimodal | Northern cardinal | yes | yes | 12017 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 37s
- Species: Northern cardinal at 93% confidence
- Traces: 21, citations: 3, alternatives: 2, disagreements: 1
- Box archive verified: true, files: 3, note SHA-256: 08ae2a75bd08cbf8b964e67a6370da46f3c93a819444f75f723fd50e68820652
- Stats: {"pineconeReads":47,"pineconeWrites":16,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
