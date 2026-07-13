---
Title: Implementation diary
Ticket: TRANSCRIPT-RAG-PI-INGESTION
Status: active
Topics:
    - javascript
    - rag
    - transcripts
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/profiles.yaml
      Note: Local Ollama embedding cache configuration (pending commit)
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/embedder-profiles.js
      Note: Embedding provider factory using the current rag.embeddings API (pending commit)
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/real_corpus.js
      Note: Manifest-driven representation experiment runner (pending commit)
ExternalSources: []
Summary: ""
LastUpdated: 2026-07-13T18:12:00-04:00
WhatFor: ""
WhenToUse: ""
---


# Implementation diary

## Goal

Build a self-contained, reproducible Pi-session corpus for the transcript-RAG experiment pipeline.

## Context

The input is three immutable Pi JSONL files. The output is a ticket-local go-minitrace archive and source manifest; no sibling checkout or SQLite schema participates.

## Quick Reference

`bash scripts/01-build-gec-rag-corpus.sh` converts the explicitly selected Pi session directory into `work/corpus/gec-rag/archive` and writes `source-manifest.json`.

## Usage Examples

Pass an alternate source directory and corpus root as the first and second arguments for a controlled test.

## Related

See the ticket design document for the artifact schema and invariants.

## Step 1: Build the selected Pi corpus

The ticket now has a conversion script that treats the selected Pi directory as read-only input. It removes only its own generated archive, invokes go-minitrace once for the complete directory, and emits a manifest containing source hashes and the archive inventory.

### Prompt Context

**User prompt (verbatim):** "Ok, create a new docmgr ticket and Create  a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet point sand pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable.\n\n\nThen work task by task, commit atappropriateintervals, keep a detailed diary as you work"

**Assistant interpretation:** Create and document a self-contained Pi ingestion path, upload the guide, then implement the work in small validated commits.

**Inferred user intent:** Produce a repeatable real-corpus foundation independent of the sibling transcript-RAG implementation.

**Commit (code):** `b4154f0` — `Add self-contained Pi corpus builder`

### What I did

- Created `TRANSCRIPT-RAG-PI-INGESTION`, its design guide, task list, and this diary.
- Uploaded the design PDF to reMarkable under `ai/2026/07/13/TRANSCRIPT-RAG-PI-INGESTION--self-contained-pi-session-ingestion-for-transcript-rag/design-doc/`.
- Implemented and ran `scripts/01-build-gec-rag-corpus.sh`.

### What worked

- One `go-minitrace convert pi` invocation produced three archives from the three selected sessions: 182, 107, and 142 turns respectively.
- The generated source manifest records SHA-256 digests and archive paths.

### What didn't work

- N/A.

### What was tricky to build

Repeated one-file conversions can leave an incomplete go-minitrace manifest. The script converts the whole directory once and refuses to delete outside its own ticket `work/corpus` directory.

### What warrants a second pair of eyes

- Confirm whether the current corpus should include all Pi roles/tool events or restrict source rows before chunking.

### What should be done in the future

- Add archive validation and the v2 source adapter, then wire the corpus into the five representation experiments.

### Code review instructions

- Read `scripts/01-build-gec-rag-corpus.sh`, then inspect the ignored generated manifest.

### Technical details

Raw source is preserved under `~/.pi`; generated corpus data lives only in this ticket’s ignored `work/` tree.

## Step 2: Wire and validate the real-corpus representation runner

The experiment playground now accepts the Pi corpus manifest directly and builds an isolated persistent representation index for one explicitly named variant. This closes the ingestion handoff: the ticket-local converted corpus can be indexed without using the sibling implementation or a SQLite authority database.

The runner deliberately selects representations and retrieval channels together. The `raw` variant creates only raw representations and queries `raw.lexical` plus `raw.vector`; generated variants opt into the cached Geppetto summarizer. This keeps the planned comparison reproducible and prevents a raw-only baseline from making unnecessary generation calls.

### Prompt Context

**User prompt (verbatim):** "create arepo and push to origin (if not done yet)"

**Assistant interpretation:** Publish the self-contained transcript-RAG work and ensure the current experiment implementation is reviewable from the intended GitHub repository.

**Inferred user intent:** Make the current implementation testable and shareable before running the larger real-corpus comparison.

**Commit (code):** Pending — the validated runner, profile correction, and ticket bookkeeping are committed together after this diary entry.

### What I did

- Added `verbs/real_corpus.js`, with explicit `raw`, `summary`, `rawSummary`, `rawQuestion`, and `all` representation/channel configurations.
- Repaired the runner's profile factory to use the current `rag.embeddings` API rather than the removed `rag.embedders` export.
- Configured the Ollama `nomic-embed-text` embedding profile to use a file cache.
- Built the vector-capable xgoja host and executed a deterministic, offline raw-corpus run against `work/corpus/gec-rag/source-manifest.json`.
- Marked Pi-ingestion task `pi05` complete after the successful end-to-end run.

### Why

- The comparison requires a stable corpus boundary and a separate Bleve index for each representation mix.
- An offline validation proves manifest loading, agentsview-unit construction, goja-text chunking, representation indexing, RRF, parent collapse, and source/citation hydration before spending time on Ollama embeddings and summaries.

### What worked

- The deterministic run indexed 431 normalized rows as 77 units, 144 source chunks, and 144 raw representations in 4,468 ms.
- Retrieval returned hydrated source evidence, channel-component ranks, unit-level collapse keys, and session/turn citations.
- The source fingerprint was `sha256:8e24af6380babfebceaccfbe314cfc34872d7487dcced39bca54d735fae58a8a`.

### What didn't work

- The first offline command used `--embed-profile deterministic`, which is not a registered Geppetto profile. It failed with `GoError: profile not found`. The supported offline selector is `deterministic-hash-smoke-only`; `--print-parsed-fields` confirmed that CLI parsing itself was correct.
- Before the profile-factory repair, the runner failed with `TypeError: Cannot read property 'geppetto' of undefined or null` because it referenced the obsolete `rag.embedders` namespace. Replacing it with `rag.embeddings` fixed the runtime API mismatch.

### What I learned

- The JS verb field name is exposed as `--embed-profile`, while the offline implementation identity is intentionally the more explicit `deterministic-hash-smoke-only`.
- The raw baseline can be validated entirely offline; live Ollama work is required only for the requested 768-dimensional comparison.

### What was tricky to build

The retrieval adapter distinguishes representation records from source chunks. The runner must pass the same selected representation set to indexing and the corresponding lexical/vector channels to retrieval. Selecting only one side would silently make an experiment incomparable. The variant table makes the coupling explicit in one module.

### What warrants a second pair of eyes

- Review whether a 1,200-rune chunk cap and no span overlap are the appropriate first real-corpus baseline.
- Review the planned queries and relevance judgments before interpreting the five live variants as a quality conclusion.

### What should be done in the future

- Run the five live Ollama variants, recording latency, cache behavior, storage, and judged retrieval quality.
- Decide from those measurements whether to extract the fluent JS experiment surface into a reusable DSL.

### Code review instructions

- Start with `scripts/playground/verbs/real_corpus.js` to review variant-to-channel coupling.
- Then read `scripts/playground/verbs/lib/embedder-profiles.js` and `scripts/playground/profiles.yaml` for provider selection and file-cache configuration.
- Reproduce the offline validation with:

```bash
scripts/playground/dist/transcript-rag-representations-vectors playground real-corpus run \\
  ttmp/2026/07/13/TRANSCRIPT-RAG-PI-INGESTION--self-contained-pi-session-ingestion-for-transcript-rag/work/corpus/gec-rag/source-manifest.json \\
  ttmp/2026/07/13/TRANSCRIPT-RAG-PI-INGESTION--self-contained-pi-session-ingestion-for-transcript-rag/work/indexes/validation-deterministic.bleve \\
  'How does the RAG implementation use SQLite and vector search?' \\
  --variant raw --embed-profile deterministic-hash-smoke-only --output json
```

### Technical details

The validated result used the `transcript-rag-real-corpus-experiment/v1` schema and the `bleve-representations-v2` mapping. The index is generated ticket-local state and remains ignored under `work/`; the manifest's source hashes are the reproducibility boundary.
