# Live verification

Generated 2026-12-30T09:44:59.802Z against https://murmuration-cak42.sprites.app

**Checks: 35/35 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| installable manifest and icon are served | pass | name=Murmuration · Backyard birding flock, icons=1, iconStatus=200 |
| proof endpoint | pass | generatedAt=2026-12-30T09:45:04.961Z |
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
| Deepgram speech synthesis | pass | status=200, bytes=21744 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard watchlist adds and removes target species | pass | scope=shared, probe=Northern cardinal, targets=0 |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=250128 |
| daily briefing calls out first sightings, repeat visitors, and watchlist hits | pass | first=American goldfinch, repeat=Northern cardinal x24, targets=Northern cardinal, hits=Northern cardinal |
| yard almanac aggregates first sightings and repeat visits | pass | scope=shared, species=6, sightings=35, top=Northern cardinal x24 |
| shareable field note has rich preview tags | pass | url=/f/run_x7wDVtDATk, title="Northern cardinal · Murmuration field note" |
| Flock Radio synthesizes multiple voices | pass | segments=5, voices=aura-2-thalia-en, aura-2-orpheus-en, aura-2-asteria-en, aura-2-zeus-en, species=Northern cardinal |
| voice follow-up transcribes, answers, and speaks | pass | heard="How is this different from a cedar waxwing?", answerChars=413, audioBytes=152784 |
| demo flight completes | pass | 34s, species=Northern cardinal, confidence=0.93 |
| field note streams before Box archive completes | pass | answerAt=2026-12-30T09:47:28.181Z, doneAt=2026-12-30T09:47:32.365Z, lag=4.2s |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=32281e9ccdb4d517 |
| demo flight flags watchlist target | pass | watchlistHit=Northern cardinal |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 1934 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 1440 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 1232 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 1882 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 1145 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 1265 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1190 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 1495 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| text | American crow | yes | yes | 1218 ms | American crow, Wild turkey, Belted kingfisher |
| text | Mallard | yes | yes | 1078 ms | Mallard, Wood duck, Common grackle |
| text | Ruby-throated hummingbird | yes | yes | 1191 ms | Ruby-throated hummingbird, European starling, American redstart |
| text | Downy woodpecker | yes | yes | 1133 ms | Downy woodpecker, Pileated woodpecker, Hairy woodpecker |
| audio | Northern cardinal | yes | yes | 2080 ms | Northern cardinal, American redstart, Indigo bunting |
| audio | Black-capped chickadee | yes | yes | 1065 ms | Black-capped chickadee, Eastern towhee, Chipping sparrow |
| audio | Blue jay | yes | yes | 996 ms | Blue jay, Common grackle, Downy woodpecker |
| audio | American robin | yes | yes | 1071 ms | American robin, Carolina wren, European starling |
| audio | American goldfinch | yes | yes | 1080 ms | American goldfinch, House wren, Song sparrow |
| photo | Northern cardinal | yes | yes | 1274 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| photo | Blue jay | yes | yes | 1321 ms | Blue jay, Eastern bluebird, White-breasted nuthatch |
| photo | Black-capped chickadee | yes | yes | 1300 ms | Black-capped chickadee, Tufted titmouse, Downy woodpecker |
| photo | American robin | yes | yes | 1174 ms | American robin, Baltimore oriole, American redstart |
| photo | American goldfinch | yes | yes | 1293 ms | American goldfinch, Baltimore oriole, Cedar waxwing |
| multimodal | Northern cardinal | yes | yes | 2685 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 34s
- Species: Northern cardinal at 93% confidence
- Traces: 21, citations: 3, alternatives: 5, disagreements: 2
- Box archive verified: true, files: 3, note SHA-256: 32281e9ccdb4d5174e15e464db18f1995afbb8373ddd614267fe7298bda7b479
- Watchlist hit: Northern cardinal
- Streaming: field note published 4.2s before Box archive completed (2026-12-30T09:47:28.181Z -> 2026-12-30T09:47:32.365Z)
- Stats: {"pineconeReads":47,"pineconeWrites":16,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
