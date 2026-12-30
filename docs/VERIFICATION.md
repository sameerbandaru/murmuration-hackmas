# Live verification

Generated 2026-12-30T09:50:10.742Z against https://murmuration-cak42.sprites.app

**Checks: 35/35 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| installable manifest, icons, and offline shell are served | pass | name=Murmuration · Backyard birding flock, icons=4, iconStatus=200, pngStatus=200, swStatus=200 |
| proof endpoint | pass | generatedAt=2026-12-30T09:50:16.034Z |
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
| Deepgram speech synthesis | pass | status=200, bytes=23904 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard watchlist adds and removes target species | pass | scope=shared, probe=Northern cardinal, targets=0 |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=248976 |
| daily briefing calls out first sightings, repeat visitors, and watchlist hits | pass | first=American goldfinch, repeat=Northern cardinal x25, targets=Northern cardinal, hits=Northern cardinal |
| yard almanac aggregates first sightings and repeat visits | pass | scope=shared, species=6, sightings=36, top=Northern cardinal x25 |
| shareable field note has rich preview tags | pass | url=/f/run_8bola92ph_, title="Northern cardinal · Murmuration field note" |
| Flock Radio synthesizes multiple voices | pass | segments=5, voices=aura-2-thalia-en, aura-2-orpheus-en, aura-2-asteria-en, aura-2-zeus-en, species=Northern cardinal |
| voice follow-up transcribes, answers, and speaks | pass | heard="How is this different from a cedar waxwing?", answerChars=399, audioBytes=161136 |
| demo flight completes | pass | 30s, species=Northern cardinal, confidence=0.93 |
| field note streams before Box archive completes | pass | answerAt=2026-12-30T09:52:20.752Z, doneAt=2026-12-30T09:52:24.701Z, lag=3.9s |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=a1482ac8971811c6 |
| demo flight flags watchlist target | pass | watchlistHit=Northern cardinal |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 2336 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 1134 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 1329 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 1703 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 1207 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 1661 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1140 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 1286 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| text | American crow | yes | yes | 1280 ms | American crow, Wild turkey, Belted kingfisher |
| text | Mallard | yes | yes | 1411 ms | Mallard, Wood duck, Common grackle |
| text | Ruby-throated hummingbird | yes | yes | 1205 ms | Ruby-throated hummingbird, European starling, American redstart |
| text | Downy woodpecker | yes | yes | 1463 ms | Downy woodpecker, Pileated woodpecker, Hairy woodpecker |
| audio | Northern cardinal | yes | yes | 1900 ms | Northern cardinal, American redstart, Indigo bunting |
| audio | Black-capped chickadee | yes | yes | 995 ms | Black-capped chickadee, Eastern towhee, Chipping sparrow |
| audio | Blue jay | yes | yes | 1007 ms | Blue jay, Common grackle, Downy woodpecker |
| audio | American robin | yes | yes | 986 ms | American robin, Carolina wren, European starling |
| audio | American goldfinch | yes | yes | 1025 ms | American goldfinch, House wren, Song sparrow |
| photo | Northern cardinal | yes | yes | 1344 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| photo | Blue jay | yes | yes | 1285 ms | Blue jay, Eastern bluebird, White-breasted nuthatch |
| photo | Black-capped chickadee | yes | yes | 1346 ms | Black-capped chickadee, Tufted titmouse, Downy woodpecker |
| photo | American robin | yes | yes | 1142 ms | American robin, Baltimore oriole, American redstart |
| photo | American goldfinch | yes | yes | 1263 ms | American goldfinch, Baltimore oriole, Cedar waxwing |
| multimodal | Northern cardinal | yes | yes | 2751 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 30s
- Species: Northern cardinal at 93% confidence
- Traces: 21, citations: 3, alternatives: 2, disagreements: 3
- Box archive verified: true, files: 3, note SHA-256: a1482ac8971811c6f3a1c2c0f10f55d91d83cc99dc7bdc327ceb58694cd948b2
- Watchlist hit: Northern cardinal
- Streaming: field note published 3.9s before Box archive completed (2026-12-30T09:52:20.752Z -> 2026-12-30T09:52:24.701Z)
- Stats: {"pineconeReads":47,"pineconeWrites":16,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
