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
