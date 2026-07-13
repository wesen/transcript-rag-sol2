---
Title: Implementation diary
Ticket: TRANSCRIPT-RAG-BLEVE-RETRIEVAL
Status: active
Topics:
    - javascript
    - rag
    - transcripts
    - vector-search
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: abs:///home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/bleve-rag.js
      Note: Persistent representation adapter and KNN pre-filter diagnosis.
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/vector.js
      Note: V2 persistent retrieval smoke command
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/vector_selftest.js
      Note: Deterministic retrieval regression suite
ExternalSources: []
Summary: Step-by-step design, implementation, validation, and review record for persistent multi-representation retrieval.
LastUpdated: 2026-07-13T15:38:14.808211584-04:00
WhatFor: Preserve exact decisions, failures, commands, and code-review guidance for this retrieval implementation.
WhenToUse: Read before continuing this ticket or reviewing its commits.
---


# Implementation diary

## Goal

Record the conversion of a primitive persistent representation index into source-grounded multi-channel transcript retrieval.

## Context

The preceding summarization ticket created source chunks and derived representation records. This ticket owns channel search, ranking, collapse, and source hydration; it does not alter summary generation semantics.

## Quick Reference

The vector host smoke command is:

```bash
ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/02-run-vector-playground-smoke.sh
```

It must demonstrate vector kind isolation and hydrated source evidence before live-corpus experiments are trusted.

## Usage Examples

Use `index.retrieve(query, options)` from the design document. Reserve `index.searchChannel()` for focused diagnosis and regression tests.

## Related

See the accompanying design document and the `TRANSCRIPT-RAG-SUMMARIZATION` experiment matrix.

## Step 1: Establish the retrieval contract

The persistent representation index had reached a useful storage boundary: it could index and search one representation kind at a time. It lacked the application-level behavior that turns those independent rankings into grounded transcript results. This step created the dedicated retrieval ticket and specified the boundary before adding more code.

The design is intentionally precise about the KNN filter bug discovered by the direct self-test. A filter put in the ordinary query is not a KNN pre-filter; only `knnWithFilter` attaches it to the vector clause. That distinction is the difference between an experiment that measures summary retrieval and one that accidentally retrieves another representation kind.

### Prompt Context

**User prompt (verbatim):** "ok go ahead, whatever"

**Assistant interpretation:** Resume the previously requested script repairs, ticketed retrieval design, implementation, validation, commits, and subsequent Geppetto cache work.

**Inferred user intent:** Make concrete forward progress after the patch-application interruption, without further process blockage.

### What I did

- Created ticket `TRANSCRIPT-RAG-BLEVE-RETRIEVAL` with six implementation tasks.
- Wrote the retrieval API contract, request/result schemas, pseudocode, validation table, and review guide.
- Related the persistent Bleve adapter, in-memory semantic reference, and vectors self-test to the design.
- Replaced the ordinary-query/KNN composition with `knnWithFilter` and updated the smoke wrapper to invoke the current representation-index verb.

**Commit (code):** `c41e54d` — `Fix representation KNN filtering`

### Why

The implementation combines two concerns that are easy to conflate: selecting derived documents and returning source evidence. The written contract establishes which object is authoritative at every stage and defines deterministic behavior for evaluation.

### What worked

- The vectors xgoja host built successfully before retrieval validation began.
- The direct self-test isolated the representation-kind leak rather than blaming embedding quality or FAISS recall.
- After rebuilding the vectors host, `representation-index-tests` passed lexical kind isolation, KNN kind isolation, normalized stored fields, and idempotent upsert coverage.

### What didn't work

- The existing vector smoke first failed with `TypeError: Object has no member 'pipeline' at vectorSearch (/vector.js:14:32(11))`; the command is still v1.
- The direct command `... vector-tests representation-index-tests --output json` failed with `Error: KNN kind filter leaked another representation`.

### What I learned

- `knnOperator` combines multiple KNN clauses. It does not make an ordinary query filter the candidate set of one KNN request.
- Parent collapse must happen inside every channel before RRF, otherwise multiple synthetic questions artificially increase one source's rank.

### What was tricky to build

Bleve has similarly named query, KNN operator, and KNN filter concepts that operate at different request layers. The design now requires the exact `matchNone + knnWithFilter` form and makes kind isolation a regression test.

### What warrants a second pair of eyes

- Confirm persistent retrieval hydrates `SourceChunk` records rather than an indexed raw representation.
- Confirm unit collapse uses a deterministic representative parent chunk when multiple chunks of the same unit rank.

### What should be done in the future

- Run the real `nomic-embed-text` experiment matrix only after cache decoding and retrieval validation complete.

### Code review instructions

- Review the design pseudocode first, then compare `bleve-rag.js` with `rag.js` `parentRrf()`.
- Re-run the vector-host smoke after implementation; inspect result components and evidence citation fields.

### Technical details

The vector channel must use `.query(bleve.matchNone()).knnWithFilter("embedding", vector, window, kindFilter, 1.0)`. The lower-level goja-bleve API applies `kindFilter` before nearest-neighbour selection.

## Step 2: Implement persistent channel fusion and source hydration

This step converted the representation index from a per-channel storage primitive into a complete persistent retriever. The new `retrieve()` method accepts named lexical and vector channels, performs parent-local deduplication before RRF, sorts ties deterministically, and only then loads the original source chunk.

The old `vector-search` command was replaced rather than adapted. It now builds the v2 source-preserving experiment, indexes its representation records, invokes persistent retrieval, and exposes components plus hydrated evidence. The smoke script exercises both unit and chunk collapse configurations.

### Prompt Context

**User prompt (verbatim):** (same as Step 1)

**Assistant interpretation:** Implement and validate the ticketed persistent retrieval pipeline after correcting the local filter defect.

**Inferred user intent:** Obtain a real, inspectable application path for comparing raw, summary, and question retrieval later.

**Commit (code):** `1019e23` — `Add persistent representation retrieval`

### What I did

- Added `retrievalChannel`, `retrievalOptions`, and source-chunk lookup validation to `bleve-rag.js`.
- Refactored `searchChannel()` into a reusable primitive and added `retrieve(query, options)`.
- Ensured `create()` and `open()` pass `chunks` through to the wrapper so hydration has the authoritative source collection.
- Expanded the vector self-test from four index checks to eight checks, including RRF, duplicate question suppression, hydration, and unit collapse.
- Replaced v1 `rag.pipeline()` usage in `vector.js` with v2 `rag.experiment()` and updated the vector smoke flags.

### Why

The experiment matrix needs a search result whose semantic ranking is explainable and whose returned text is original evidence. A native Bleve hybrid score alone cannot provide parent-aware aggregation or component diagnostics for derived representation records.

### What worked

- `xgoja build -f .../xgoja-vectors.yaml` completed successfully.
- `representation-index-tests --output json` passed all eight assertions.
- `scripts/02-run-vector-playground-smoke.sh` completed successfully and returned 28 persistent representation documents, RRF components for all selected channels, original source text, and exact citation coordinates.

### What didn't work

- The first expanded self-test failed with `missing evidence chunk chunk-a at /lib/bleve-rag.js:240:32(16)`. `create()` had passed only the reduced validation object to `wrap()`, dropping the supplied chunks.
- Passing `{ ...validated, chunks: options?.chunks }` through both `create()` and `open()` fixed the omission; the rebuilt host then passed.

### What I learned

- Storage validation and runtime wrapper state must preserve different data: the former needs only dimensions/path/embedder, while the latter also needs source evidence for hydration.
- A unit-collapse result must select a representative source chunk deterministically. The implementation uses the lexicographically smallest contributing chunk key.

### What was tricky to build

The storage adapter indexes representations, but it cannot reconstruct a source chunk from stored representation fields without weakening the source-authority boundary. The fix was not to duplicate source text into every result; it was to carry an explicit immutable source-chunk lookup alongside the index lifetime and reject missing parents.

### What warrants a second pair of eyes

- Check whether lexicographically smallest contributing chunk is the desired representative for unit collapse, versus first/highest-scoring contributing chunk.
- Check the lifecycle policy for reopening a persisted index: the caller must provide the matching source chunk collection before calling `retrieve()`.

### What should be done in the future

- Add a persisted generation manifest/source-chunk loader if indexes need to be reopened independently of their experiment generation.
- Use the real `nomic-embed-text` profile only after the Geppetto cache-profile fix is released and selected by the playground.

### Code review instructions

- Start in `bleve-rag.js`: inspect `searchChannel`, then `retrieve`, then `create/open` option propagation.
- Read `vector_selftest.js` for concrete parent/citation expectations.
- Validate with `scripts/02-run-vector-playground-smoke.sh`; inspect that component `text` can be generated while `evidence.text` is source text.

### Technical details

For a parent at rank `r` in one channel, `retrieve()` adds `1 / (rankConstant + r)`. The channel-local `seenParents` set is reset per channel, so a parent contributes once in `question.lexical` even if it has several generated question documents, but may legitimately contribute again in `summary.vector`.
