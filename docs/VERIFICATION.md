# Live verification

Generated 2026-12-30T00:08:48.483Z against https://murmuration-cak42.sprites.app

**Checks: 34/34 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| proof endpoint | pass | generatedAt=2026-12-30T00:08:57.155Z |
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
| Deepgram speech synthesis | pass | status=200, bytes=24624 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard watchlist adds and removes target species | pass | scope=shared, probe=Northern cardinal, targets=0 |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=242064 |
| daily briefing calls out first sightings, repeat visitors, and watchlist hits | pass | first=American goldfinch, repeat=Northern cardinal x22, targets=Northern cardinal, hits=Northern cardinal |
| yard almanac aggregates first sightings and repeat visits | pass | scope=shared, species=6, sightings=33, top=Northern cardinal x22 |
| shareable field note has rich preview tags | pass | url=/f/run_u5mn2dl-FE, title="American goldfinch · Murmuration field note" |
| Flock Radio synthesizes multiple voices | pass | segments=5, voices=aura-2-thalia-en, aura-2-orpheus-en, aura-2-asteria-en, aura-2-zeus-en, species=American goldfinch |
| voice follow-up transcribes, answers, and speaks | pass | heard="How is this different from a cedar waxwing?", answerChars=596, audioBytes=219888 |
| demo flight completes | pass | 33s, species=Northern cardinal, confidence=0.93 |
| field note streams before Box archive completes | pass | answerAt=2026-12-30T00:13:03.147Z, doneAt=2026-12-30T00:13:07.239Z, lag=4.1s |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=c0fd7396e90cfbe5 |
| demo flight flags watchlist target | pass | watchlistHit=Northern cardinal |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 7300 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 4342 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 3086 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 1935 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 7912 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 2015 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1620 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 1051 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| text | American crow | yes | yes | 1331 ms | American crow, Wild turkey, Belted kingfisher |
| text | Mallard | yes | yes | 1564 ms | Mallard, Wood duck, Common grackle |
| text | Ruby-throated hummingbird | yes | yes | 1763 ms | Ruby-throated hummingbird, European starling, American redstart |
| text | Downy woodpecker | yes | yes | 1368 ms | Downy woodpecker, Pileated woodpecker, Hairy woodpecker |
| audio | Northern cardinal | yes | yes | 8529 ms | Northern cardinal, American redstart, Indigo bunting |
| audio | Black-capped chickadee | yes | yes | 5033 ms | Black-capped chickadee, Eastern towhee, Chipping sparrow |
| audio | Blue jay | yes | yes | 3766 ms | Blue jay, Common grackle, Downy woodpecker |
| audio | American robin | yes | yes | 4074 ms | American robin, Carolina wren, European starling |
| audio | American goldfinch | yes | yes | 5030 ms | American goldfinch, House wren, Song sparrow |
| photo | Northern cardinal | yes | yes | 2540 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| photo | Blue jay | yes | yes | 2435 ms | Blue jay, Eastern bluebird, White-breasted nuthatch |
| photo | Black-capped chickadee | yes | yes | 4086 ms | Black-capped chickadee, Tufted titmouse, Downy woodpecker |
| photo | American robin | yes | yes | 2392 ms | American robin, Baltimore oriole, American redstart |
| photo | American goldfinch | yes | yes | 5929 ms | American goldfinch, Baltimore oriole, Cedar waxwing |
| multimodal | Northern cardinal | yes | yes | 8045 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 33s
- Species: Northern cardinal at 93% confidence
- Traces: 21, citations: 3, alternatives: 3, disagreements: 1
- Box archive verified: true, files: 3, note SHA-256: c0fd7396e90cfbe58f892e7b76e4f29d5d69116a84d60adce42a8acd3434fca9
- Watchlist hit: Northern cardinal
- Streaming: field note published 4.1s before Box archive completed (2026-12-30T00:13:03.147Z -> 2026-12-30T00:13:07.239Z)
- Stats: {"pineconeReads":126,"pineconeWrites":112,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
