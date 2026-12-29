# Live verification

Generated 2026-12-29T16:51:02.335Z against https://murmuration-cak42.sprites.app

**Checks: 25/25 passed**

| Check | Result | Detail |
| --- | --- | --- |
| health endpoint | pass | pinecone=connector, model=deepseek/deepseek-v4.1-flash-eco |
| Pinecone connector active | pass | connector |
| Gemini embeddings configured | pass | corpusSpecies=50 |
| Deepgram configured | pass | voice in/out |
| Box configured | pass | archive + journal |
| proof endpoint | pass | generatedAt=2026-12-29T16:51:06.173Z |
| zero raw provider keys in Sprite env | pass | rawKeysInEnv=[] |
| all six connectors on | pass | {"pinecone":true,"deepgram":true,"box":true,"openGateway":true,"geminiEmbeddings":true,"workos":true} |
| corpus loaded | pass | species=50, audio=93, photos=49 |
| WorkOS AuthKit configured | pass | configured=true, user=signed out |
| WorkOS sign-in redirect | pass | status=302 |
| text retrieval top-1 accuracy | pass | 11/12 |
| text retrieval top-3 accuracy | pass | 12/12 |
| audio retrieval top-1 accuracy | pass | 5/5 |
| audio retrieval top-3 accuracy | pass | 5/5 |
| photo retrieval top-1 accuracy | pass | 5/5 |
| photo retrieval top-3 accuracy | pass | 5/5 |
| multimodal retrieval top-1 | pass | {"semantic":3,"lexical":2,"gemini":1,"audio":1,"image":1,"rerank":1} |
| Deepgram speech synthesis | pass | status=200, bytes=25776 |
| Deepgram voice roundtrip | pass | heard="I saw a bright red bird with a pointed crest and a black mask." |
| Box journal lists archived files | pass | entries=24, folder=Murmuration Yard Journal |
| yard briefing uses Box and Pinecone | pass | boxNotes=4, memories=6, audioBytes=192096 |
| demo flight completes | pass | 89s, species=Northern cardinal, confidence=0.94 |
| demo flight identifies Northern cardinal | pass | Northern cardinal |
| demo flight archives verified Box files | pass | files=3, sha256=c84836580cbaba86 |

## Retrieval benchmark

| Kind | Expected | Top 1 | Top 3 | Latency | Top 3 returned |
| --- | --- | --- | --- | ---: | --- |
| text | Northern cardinal | yes | yes | 5384 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |
| text | Black-capped chickadee | yes | yes | 2937 ms | Black-capped chickadee, Eastern phoebe, Tufted titmouse |
| text | Blue jay | yes | yes | 1225 ms | Blue jay, Great blue heron, Eastern bluebird |
| text | Chipping sparrow | yes | yes | 1558 ms | Chipping sparrow, Eastern phoebe, White-throated sparrow |
| text | American goldfinch | yes | yes | 1162 ms | American goldfinch, American redstart, Scarlet tanager |
| text | Baltimore oriole | no | yes | 1225 ms | Cedar waxwing, Baltimore oriole, Scarlet tanager |
| text | Mourning dove | yes | yes | 1397 ms | Mourning dove, Eastern phoebe, Eastern bluebird |
| text | Red-tailed hawk | yes | yes | 1191 ms | Red-tailed hawk, Cooper's hawk, Cedar waxwing |
| text | American crow | yes | yes | 2199 ms | American crow, Wild turkey, Belted kingfisher |
| text | Mallard | yes | yes | 1146 ms | Mallard, Wood duck, Common grackle |
| text | Ruby-throated hummingbird | yes | yes | 1156 ms | Ruby-throated hummingbird, European starling, American redstart |
| text | Downy woodpecker | yes | yes | 1153 ms | Downy woodpecker, Pileated woodpecker, Hairy woodpecker |
| audio | Northern cardinal | yes | yes | 1717 ms | Northern cardinal, American redstart, Indigo bunting |
| audio | Black-capped chickadee | yes | yes | 1089 ms | Black-capped chickadee, Eastern towhee, Chipping sparrow |
| audio | Blue jay | yes | yes | 959 ms | Blue jay, Common grackle, Downy woodpecker |
| audio | American robin | yes | yes | 1037 ms | American robin, Carolina wren, European starling |
| audio | American goldfinch | yes | yes | 1083 ms | American goldfinch, House wren, Song sparrow |
| photo | Northern cardinal | yes | yes | 1101 ms | Northern cardinal, Scarlet tanager, Red-bellied woodpecker |
| photo | Blue jay | yes | yes | 1317 ms | Blue jay, Eastern bluebird, White-breasted nuthatch |
| photo | Black-capped chickadee | yes | yes | 1435 ms | Black-capped chickadee, Tufted titmouse, Downy woodpecker |
| photo | American robin | yes | yes | 1308 ms | American robin, Baltimore oriole, American redstart |
| photo | American goldfinch | yes | yes | 1301 ms | American goldfinch, Baltimore oriole, Cedar waxwing |
| multimodal | Northern cardinal | yes | yes | 4808 ms | Northern cardinal, Scarlet tanager, Cedar waxwing |

## Demo flight

- Status: done in 89s
- Species: Northern cardinal at 94% confidence
- Traces: 21, citations: 6, alternatives: 5, disagreements: 2
- Box archive verified: true, files: 3, note SHA-256: c84836580cbaba860d7e668f73d38e86da39d4721df5739481aa6b3194cc5762
- Stats: {"pineconeReads":47,"pineconeWrites":16,"recalledMemories":5,"agents":3,"birdCandidates":6}

## Reproduce

```bash
VERIFY_BASE_URL=https://murmuration-cak42.sprites.app node scripts/verify_live.mjs --with-flight
```
