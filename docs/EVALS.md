# Golden-flight evaluation

Generated **2026-12-29T23:34:05.624Z** against https://murmuration-cak42.sprites.app. Commit `aec5f11`.

Five fixed birding cases are scored on identification, citation coverage, disagreement quality, Box verification, and latency. Run with `--live` to create fresh flights, or without it to score the latest existing runs that match the golden prompts.

## Summary

| Metric | Result |
| --- | ---: |
| Cases passed | 5/5 |
| Identification accuracy | 100% |
| Point citation coverage | 100% |
| Disagreement quality score | 100% |
| Average flight time | 40.8s |
| Slowest flight | 51s |
| Cases with all three agents | 5/5 |
| Cases with Box archive verified | 5/5 |

## Cases

| Case | Expected | Predicted | Correct | Citation coverage | Disagreement score | Traces | Agents | Alternatives | Box | Time |
| --- | --- | --- | :---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |
| Northern cardinal, multimodal demo | Northern cardinal | Northern cardinal | yes | 3/3 (100%) | 100% | 21 | 3/3 | 3 | verified | 51s |
| Black-capped chickadee, text | Black-capped chickadee | Black-capped chickadee | yes | 5/5 (100%) | 100% | 21 | 3/3 | 3 | verified | 35s |
| Blue jay, text | Blue jay | Blue jay | yes | 5/5 (100%) | 100% | 21 | 3/3 | 5 | verified | 41s |
| Chipping sparrow, text | Chipping sparrow | Chipping sparrow | yes | 3/3 (100%) | 100% | 21 | 3/3 | 3 | verified | 37s |
| American goldfinch, text | American goldfinch | American goldfinch | yes | 4/4 (100%) | 100% | 22 | 3/3 | 3 | verified | 40s |

## Metric definitions

- **Identification accuracy:** the identified common name matches the expected species.
- **Point citation coverage:** share of answer points that cite at least one source present in the field note citations. A case passes at 75% or higher and must cite the identified species.
- **Disagreement quality score:** 0.4 for at least one challenge trace in the flight, 0.3 for at least one disagreement kept in the field note, and 0.3 for a kept disagreement that references a real trace and has substantive text. A case passes at 60% or higher.
- **Pass:** flight done, correct species, citation coverage at least 75%, species citation present, disagreement score at least 60%, and Box archive verified.
- **Agents:** distinct Scout, Skeptic, and Weaver traces present in the flight.

## History

| Run at | Commit | Passed | Accuracy | Citation coverage | Disagreement | Avg time |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 2026-12-29T23:34:05.624Z | `aec5f11` | 5/5 | 100% | 100% | 100% | 40.8s |

## Reproduce

```bash
node scripts/eval_flights.mjs --live
node scripts/eval_flights.mjs
```
