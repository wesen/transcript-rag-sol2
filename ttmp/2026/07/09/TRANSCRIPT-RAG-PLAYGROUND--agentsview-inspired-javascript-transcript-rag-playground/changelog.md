# Changelog

## 2026-07-09

- Completed the intern guide, executable playground, strict docmgr validation, and final reMarkable delivery bundle.
- `bd27ad7` — Added a live negative test that tampers with persisted embedding dimensions and proves search rejects profile identity drift before querying.
- `7474f7a` — Added `--embed-profile` to persistent builds, persisted provider/profile/model/dimensions in generation plans, reopened the exact profile for search and evaluation, rejected profile drift, and added a live Ollama end-to-end smoke suite.
- `c2b70e7` — Added the self-contained `ollama-nomic-embedding` profile using local Ollama `nomic-embed-text` at 768 dimensions.
- `ff9258d` — Added `transcript-rag-evaluation/v1` judgments, precision/recall/hit-rate/MRR/nDCG metrics, four-mode `transcript-rag-evaluation-report/v1` output, and automated assertions. Renamed the report destination to `--report-file` after diagnosing its collision with Glazed’s reserved `--output-file` flag.
- `415972a` — Added fingerprint-addressed persistent generations, `transcript-rag-generation/v1` manifests, atomic `CURRENT` activation, idempotent reuse/resume, reopen validation, and active/retired lifecycle tests.
- `6f4750c` — Extracted the reusable Bleve adapter and made retrieval semantics explicit: `lexical`, `semantic`, `native-rrf`, and `unit-rrf`. Added component evidence and a golden duplicate-chunk fusion test.
- `bf69e4c` — Added canonical plans and fingerprints, structured diagnostics, deterministic unit/chunk keys, rune and byte offsets, content hashes, citations, anchor selection, and pluggable document/chunk strategies.
- `94ab10c` — Completed the AgentsView and local API research, captured requested CLI help, wrote the intern-facing design, and checked in the first minitrace/Geppetto/Bleve xgoja prototypes.
- `68192fb` — Created the docmgr workspace and ticket structure.

### Validated architectural decisions

- Compose go-minitrace, Geppetto, goja-bleve, and xgoja in JavaScript before introducing a custom Go RAG subsystem.
- Use user documents plus consecutive assistant runs as the baseline representation while keeping strategies pluggable.
- Keep the authoritative transcript store separate from disposable, fingerprinted search generations.
- Name native chunk-level and explicit unit-level RRF separately and retain component ranks/scores.
- Persist only canonical serializable plans/manifests; keep native handles runtime-local.
- Treat deterministic embeddings and tiny judgments as offline contract fixtures, not production quality evidence.
- Default persistent builds to the ticket-local Ollama profile and make offline deterministic embeddings an explicit opt-in.
- Persist embedding identity in the immutable build plan and never accept a search/evaluation-time override.

### Validation

All five checked-in smoke suites pass: base contracts, FAISS-backed vector/fusion behavior, persistent generation lifecycle, retrieval evaluation, and live Geppetto/Ollama semantic retrieval.

Ticket closed after the real-embedding follow-up and strict documentation validation passed.
