# NeuroRoute: design decisions (interview notes)

## Model slots (filled in after Phase 0)
| Slot | Model | Why |
|---|---|---|
| small | TBD | |
| medium | TBD | |
| large | TBD | |
| verifier | TBD | different family from answering models |
| judge | TBD | independent of answering models |

## Provider limits (verified Phase 0)
- Per-model free limits from the Groq Limits page: TBD
- Daily reset time observed: TBD

## Decisions
1. Fast path = small model + retrieval (corpus is fictional, so nothing is answerable without retrieval).
2. Fixed baseline = same retrieval + one large-model call, no estimator/verifier/escalation.
