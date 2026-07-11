# Changelog

## 2026-07-10

- Initial workspace created


## 2026-07-10

Step 1: created the hard-cut v2 design, experiment matrix, diary, and ordered implementation tasks; recorded unmerged goja-text PR #10 as a pinned dependency

### Related Files

- /home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/design-doc/01-summarization-representation-architecture-and-implementation-guide.md — Intern-ready implementation design and v2 contracts


## 2026-07-10

Step 2: copied the baseline playground into the new ticket, excluded generated artifacts, and verified xgoja can build with the unmerged local goja-text chunking provider

### Related Files

- /home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/xgoja.yaml — Provider integration validated by xgoja doctor and build


## 2026-07-10

Step 3: replaced the v1 chunk-only pipeline with a source-preserving v2 experiment, raw/summary/question representations, parent-aware memory RRF, and raw evidence hydration

### Related Files

- /home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/rag.js — Primary v2 implementation


## 2026-07-11

Step 4: added Geppetto-backed structured summary and synthetic-question generation, content-addressed cache, Qwen3 response extraction, and live cache smoke validation (commit c482bc3)

### Related Files

- /home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/06-run-live-summary-smoke.sh — Reproducible live generation and cache smoke
- /home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/rag.js — Geppetto summarizer, strict response extractor, and cache


## 2026-07-11

Step 5: pinned released goja-text v0.1.2 in host configuration and generation identity; offline contracts rebuilt successfully (commit 8298657)

### Related Files

- /home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/xgoja.yaml — Released module version and local development replacement

