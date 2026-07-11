---
Title: Implementation diary
Ticket: TRANSCRIPT-RAG-REPRESENTATION-INDEX
Status: active
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/bleve-rag.js
      Note: V2 representation-document mapping and kind-filtered channel search (commit 68d4c71)
ExternalSources: []
Summary: Chronological record of the persistent representation-index design, implementation checkpoints, validation evidence, and migration decisions.
LastUpdated: 2026-07-11T16:53:12.119892722-04:00
WhatFor: Preserve the evidence and reasoning needed to safely hard-cut the transcript-RAG persistent storage layer to v2.
WhenToUse: Read before resuming index, manifest, retrieval, or evaluation work in this ticket; update after each task-level checkpoint.
---


# Implementation diary

## Goal

Record how the v1 persistent chunk index is replaced with a v2 persistent representation index without losing source evidence or confusing generated text with citations.

## Context

The preceding summarization ticket proved source-preserving goja-text chunking, v2 representation records, local Geppetto structured generation, Qwen3 response handling, and content-addressed caching. It deliberately did not alter the old persistent Bleve store. This ticket begins at that seam: the in-memory v2 representation model is valid, while the persistent index and generation lifecycle are still v1.

No compatibility work is authorized. Existing v1 persistent data is an evaluation baseline, not an input to the new system.

## Quick Reference

| Invariant | Required v2 behavior |
| --- | --- |
| Search unit | Every indexed document represents exactly one raw, summary, or question record. |
| Channel isolation | A channel query filters `representationKind` inside Bleve. |
| Scoring | Duplicate records from one parent contribute once per channel before RRF. |
| Evidence | Every final result hydrates immutable raw source text by `parentChunkKey`. |
| Persistence | The manifest records separate source-chunk and representation counts. |
| Activation | Any orphan, dimension mismatch, or count mismatch fails the generation. |

## Usage Examples

Use the design guide to implement one storage primitive at a time. Build and test the vector host before changing retrieval fusion. After each passing task, commit code, then update this diary, task state, changelog, and related-file links.

## Step 1: Create a focused persistent-index ticket and design

The generation checkpoint made the boundary visible. The JavaScript experiment can create raw, summary, and question records in memory, but the persistent Bleve code still consumes only v1 chunks. This ticket isolates the storage and retrieval migration so failures can be attributed to schema, filtering, ranking, or hydration rather than model generation.

### Prompt Context

**User prompt (verbatim):** "now continue. Create a new docmgr ticket and design doc for the next step?"

**Assistant interpretation:** Create a dedicated ticket and technical design for the persistent v2 multi-representation index phase before implementation continues.

**Inferred user intent:** Make the next hard-cut phase independently understandable and executable by an intern, with explicit storage, search, provenance, and validation contracts.

### What I did

- Created ticket `TRANSCRIPT-RAG-REPRESENTATION-INDEX`, an intern-facing design, and this diary.
- Inspected the v1 Bleve mapping, v1 generation lifecycle, old command layer, v2 representation producer, and goja-bleve query API.
- Defined the document schema, channel-search API, source catalog, manifest v2 contract, failure cases, test matrix, and implementation order.

### Why

- The persistent index is a separate correctness boundary. If it is changed while adding fusion, failures cannot be attributed to schema, filtering, ranking, or hydration.
- The representation model requires one document per representation. This cannot be a minor extension of a one-document-per-chunk API.

### What worked

- The v2 source and representation model already contains the stable keys, citations, and generator provenance needed by persistent indexing.
- goja-bleve exposes exact term and conjunction query builders, which support a representation-kind filter inside every channel query.

### What didn't work

- The orientation command `docmgr ticket list --limit 30` failed because this CLI does not implement `--limit`:

  ```text
  Error: unknown flag: --limit
  ```

  Ticket and document creation were unaffected.

### What I learned

- The v1 `unit-rrf` implementation collapses results inside storage, which is incompatible with per-representation channel diagnostics and channel-local parent deduplication.
- A source catalog is necessary even when Bleve stores citation fields, because generated representation text must never become hydrated evidence.

### What was tricky to build

- “Index the summary” is incomplete without document identity, parent keys, source hydration, exact filtering, duplicate policy, manifest identity, and failure behavior.
- Vector retrieval can appear to work while a filter is ineffective. A focused vector test must prove that the ordinary Boolean kind filter constrains KNN candidates.

### What warrants a second pair of eyes

- Confirm the one-index-plus-filter layout before implementation starts.
- Confirm the initial collapse default. The design supports chunk and unit collapse but selects chunk as the safer first default.

### What should be done in the future

- Implement the v2 storage adapter and focused vector tests as the first code task.

### Code review instructions

- Start with the design guide's proposed solution and implementation-plan sections.
- Compare v1 `bleve-rag.js` and `generations.js` directly to the v2 contract.
- Run `docmgr doctor --ticket TRANSCRIPT-RAG-REPRESENTATION-INDEX --stale-after 30` before implementation.

### Technical details

```text
v1: source chunk -> one document -> storage-owned fusion
v2: representation -> one document -> filtered channel -> parent fusion -> raw hydration
```

## Step 2: Replace the persistent storage primitive with representation documents

The first implementation step removes the v1 chunk-document adapter. The replacement accepts only `transcript-rag-representation/v2` records, embeds each representation's own text, and stores its representation kind, parent keys, citation locator, content identity, and generator fingerprint. It exposes no storage-owned RRF or unit-collapse mode; those responsibilities will move to the retrieval task where channel membership is visible.

The normal generated host builds after the change, and the ten deterministic source/representation contracts still pass. This checkpoint intentionally does not claim vector-filter validation yet: the next task adds a vector-host test that proves the Boolean representation-kind filter constrains KNN candidates.

### Prompt Context

**User prompt (verbatim):** "continue"

**Assistant interpretation:** Start the first ordered implementation task in the new persistent-index ticket and keep task-level commits and diary evidence.

**Inferred user intent:** Replace the incorrect v1 storage boundary with a precise v2 primitive before changing generation lifecycle or retrieval behavior.

**Commit (code):** `68d4c7109b2f0de0059aed23319d4153cccf6682` — "Index transcript RAG representations in Bleve"

### What I did

- Replaced v1 stored fields with representation-kind, parent-key, source-locator, text-hash, and generator-fingerprint fields.
- Replaced `indexChunks` with `indexRepresentations` and made representation keys the idempotent Bleve document IDs.
- Replaced overloaded `search(... mode: unit-rrf)` with `searchChannel({ kind, mode, query, overfetch })`.
- Required exact `representationKind` term filters in both lexical and vector requests.
- Built the normal xgoja host and ran `playground rag-tests contract-tests --output json` successfully.

### Why

- One document per representation is necessary to measure raw, summary, and question retrieval independently.
- A search primitive that accepts one named kind and one retrieval mode makes channel boundaries enforceable before fusion begins.

### What worked

- The generated host compiled successfully after the hard-cut API replacement.
- All ten existing deterministic contracts passed, including source ranges, representation shape, parser handling, cache behavior, and in-memory parent fusion.

### What didn't work

- N/A. Vector-filter behavior is deliberately not inferred from the normal host; it remains the next focused test task.

### What I learned

- The existing representation records already contain the exact fields the persistent adapter needs. No conversion layer or compatibility adapter is required.
- Removing v1 storage-owned fusion keeps future rank diagnostics attributable to explicit channels.

### What was tricky to build

- A pure KNN request needs an ordinary query filter as well as its vector clause. The adapter now expresses that filter, but only the vector-enabled host can prove provider behavior.

### What warrants a second pair of eyes

- Review the selected stored fields and confirm the generator fingerprint should use the current `settingsFingerprint` field until a richer generator fingerprint is introduced.

### What should be done in the future

- Implement deterministic vector-host tests for exact kind isolation, KNN filtering, normalized hits, and idempotent upsert.

### Code review instructions

- Start with `bleve-rag.js`: `makeMapping`, `indexDocument`, `indexRepresentations`, and `searchChannel`.
- Validate with the normal host build and `playground rag-tests contract-tests --output json`.

### Technical details

```text
RepresentationRecord -> Bleve document ID = representation key
lexical channel      -> conjunction(match(text), term(representationKind))
vector channel       -> query(term(representationKind)) + KNN(embedding)
```

## Related

- [Persistent representation index design](../design-doc/01-persistent-representation-index-design-and-implementation-guide.md)
- [Previous summarization ticket](../../10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/index.md)
