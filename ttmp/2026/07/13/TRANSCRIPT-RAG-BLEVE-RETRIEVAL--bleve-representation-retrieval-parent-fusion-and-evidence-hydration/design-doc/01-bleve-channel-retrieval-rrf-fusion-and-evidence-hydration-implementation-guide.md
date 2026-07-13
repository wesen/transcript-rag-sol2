---
Title: Bleve channel retrieval, RRF fusion, and evidence hydration implementation guide
Ticket: TRANSCRIPT-RAG-BLEVE-RETRIEVAL
Status: active
Topics:
    - javascript
    - rag
    - transcripts
    - vector-search
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: abs:///home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/bleve-rag.js
      Note: |-
        Persistent representation mapping and primitive channel searches extended by this ticket.
        Vector pre-filter and forthcoming persistent retrieval adapter
    - Path: abs:///home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/rag.js
      Note: In-memory reference implementation for parent-aware RRF and evidence hydration.
    - Path: abs:///home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/vector_selftest.js
      Note: |-
        Deterministic vectors-host regression tests.
        Regression coverage for representation kind isolation
ExternalSources: []
Summary: Intern-ready design for persistent multi-representation channel retrieval, correct KNN filtering, RRF, parent collapse, and source citation hydration.
LastUpdated: 2026-07-13T15:38:14.725912552-04:00
WhatFor: Specify the API, invariants, algorithms, failure behavior, and validation plan for persistent transcript representation retrieval.
WhenToUse: Use before implementing or reviewing retrieval over raw, summary, and question representations.
---


# Bleve channel retrieval, RRF fusion, and evidence hydration implementation guide

## Executive Summary

The transcript playground separates immutable source chunks from searchable representation documents. A raw chunk, generated summary, and synthetic questions can all point to the same source chunk. The persistent Bleve adapter can index those documents and execute one `{ kind, mode }` search, but it cannot yet answer a complete retrieval request.

This design adds that missing layer in JavaScript. A request names independent channels such as `raw.lexical`, `summary.vector`, and `question.vector`. The adapter searches them independently, gives each parent at most one contribution per channel, combines parent ranks using reciprocal-rank fusion (RRF), collapses at chunk or unit granularity, then attaches the original source text and citation. No custom Go code is necessary for this iteration.

## System Map

```text
SourceChunk ──> RawRepresentation ──────> raw.lexical / raw.vector ───┐
       │                                                               │
       ├──> SummaryRepresentation ────> summary.lexical / summary.vector ─┼─> parent RRF
       │                                                               │       │
       └──> QuestionRepresentation(s) ─> question.lexical / question.vector ─┘       │
                                                                                       v
                                                                         collapse chunk or unit
                                                                                       │
                                                                                       v
                                                                     hydrate SourceChunk + citation
```

The index owns representation documents. The source-chunk lookup owns evidence. This division prevents generated wording from being returned as a quotation.

## Current Problem

The old `vector.js` command still calls the removed v1 `rag.pipeline()` builder. It must be rewritten against v2 `rag.experiment()`. More importantly, the persistent vector channel currently tries to constrain vector results with:

```javascript
.query(kindFilter)
.knnOperator("and")
.knn("embedding", vector, window, 1.0)
```

This is incorrect. `knnOperator` combines multiple KNN clauses; it does not make an ordinary query a KNN candidate pre-filter. The direct self-test therefore correctly observed a summary/question channel returning another kind.

The in-memory `rag.retrieval.parentRrf()` has the desired high-level semantics, but it reaches only the hash/cosine test index and supports only vector channels. The persistent adapter needs equivalent observable behavior plus lexical channels.

## Proposed JavaScript API

```javascript
const index = bleveRag.create({
  path: "work/representations.bleve",
  chunks: snapshot.chunks,
  representations: snapshot.representations,
  embedder,
});

const result = index.retrieve("Which decision changed the index backend?", {
  channels: ["raw.lexical", "raw.vector", "summary.vector", "question.vector"],
  limit: 5,
  overfetch: 30,
  rankConstant: 60,
  collapse: "chunk",
});
```

### Request contract

- `channels`: non-empty array of `<representation-kind>.<mode>` strings.
  - kinds: `raw`, `summary`, `question`.
  - modes: `lexical`, `vector`.
- `limit`, `overfetch`, and `rankConstant`: positive integers.
- `collapse`: exactly `chunk` or `unit`.
- a requested kind with no indexed documents returns an empty channel, not an error.
- unknown kinds, modes, option keys, or a missing hydrated parent are errors.

### Result contract

```javascript
{
  rank: 1,
  collapseKey: "chunk:v2/...",
  parentChunkKey: "chunk:v2/...",
  parentUnitKey: "unit:v1/...",
  score: 0.0325,
  components: {
    "summary.vector": {
      rank: 1,
      score: 0.91,
      representationKey: "representation:v2/...",
      representationKind: "summary",
      text: "diagnostic generated representation text"
    }
  },
  evidence: {
    schema: "transcript-rag-source-chunk/v2",
    text: "original transcript passage",
    citation: { sessionId: "...", ordinalStart: 12, ordinalEnd: 14, anchorOrdinal: 12 }
  }
}
```

Only `evidence.text` and `evidence.citation` are source-grounded output. Component text is retained exclusively to explain retrieval.

## Correct Channel Construction

Lexical requests constrain the text query using the representation kind:

```javascript
bleve.search()
  .query(bleve.conjunction(bleve.match(query).field("text"), kindFilter))
  .fields(STORED_FIELDS)
  .size(window)
  .build()
```

Vector requests use the released goja-bleve KNN pre-filter API:

```javascript
bleve.search()
  .query(bleve.matchNone())
  .knnWithFilter("embedding", embedder.embed(query), window, kindFilter, 1.0)
  .fields(STORED_FIELDS)
  .size(window)
  .build()
```

This filtering happens before nearest-neighbour selection. Post-filtering the returned KNN hits is incorrect because it can discard all candidates even when matching documents exist.

## Ranking Algorithm

For each channel, retain the first hit for each selected parent. This prevents multiple generated questions from one source chunk from increasing one channel's contribution. Across channels, contributions remain additive because distinct retrieval signals are intentionally being combined.

```text
candidates = map keyed by collapse key
for channel in parsed channels:
    hits = searchChannel(channel.kind, channel.mode, query, overfetch)
    seen = empty set
    parentRank = 0
    for hit in hits in rank order:
        key = hit.parentChunkKey when collapse == chunk else hit.parentUnitKey
        if key in seen: continue
        seen.add(key)
        parentRank += 1
        candidate = candidates[key]
        candidate.score += 1 / (rankConstant + parentRank)
        candidate.components[channel.name] = diagnostic(hit, parentRank)

ordered = candidates sorted by descending score, then ascending collapse key
for candidate in ordered.take(limit):
    evidence = sourceChunks[candidate.parentChunkKey]
    require evidence
    return candidate with stable result rank and evidence
```

The formula is:

```text
RRF(parent) = Σ 1 / (rankConstant + channelParentRank)
```

Rank is intentionally used rather than component score, because lexical and vector score scales are incomparable.

## Design Decisions

### Pre-filter KNN instead of combining ordinary and KNN queries

`knnWithFilter` is selected because it is the explicit goja-bleve API that limits a particular KNN clause's candidate corpus. The ordinary-query approach is rejected because it leaks kinds. A channel may legitimately return fewer than `overfetch` hits; unrelated kinds must never fill its window.

### Collapse inside a channel before RRF

One chunk may have several questions. If each received a separate RRF term, the number of questions generated would bias results. Channel-local collapse retains only the best representation for a parent in that channel. Cross-channel scores add normally.

### Hydrate after ranking

Hydration is delayed until after fusion and final truncation. This reduces intermediate payloads and makes the source/derived-text boundary mechanically visible. A missing parent means the generation/index contract is invalid and must fail rather than return invented evidence.

### Keep the API JavaScript-first

The module already exposes persistent indexes, field filters, KNN pre-filtering, and result fields. Implementing the modest orchestration algorithm in JavaScript keeps experiments rapidly configurable. A shared DSL extraction requires evidence of repeated use or a measured performance limitation.

## Implementation Plan

1. Replace the incorrect KNN request with `knnWithFilter` and make the direct self-test pass.
2. Add source-chunk lookup and strict option/channel parsing to `bleve-rag.js`.
3. Implement `retrieve()` using the parent-RRF pseudocode and deterministic tie-breaking.
4. Rewrite `vector.js` as a v2 fixture command that indexes representations and invokes `retrieve()`.
5. Extend `vector_selftest.js` to cover lexical and vector kind isolation, duplicate-parent suppression, chunk/unit collapse, component diagnostics, evidence text, and citation identity.
6. Run the generated vectors host and its smoke script. Record failures and commands in the diary.

## Validation Matrix

| Case | Input | Required result |
| --- | --- | --- |
| Vector kind isolation | one raw, summary, and question parent | `question.vector` only returns questions |
| Lexical kind isolation | same fixture | `summary.lexical` only returns summaries |
| Duplicate questions | two questions for one parent | one RRF component from question channel |
| Cross-channel signal | raw and summary hit same parent | two components and two RRF terms |
| Unit collapse | two chunks in one unit | one result with deterministic representative chunk |
| Hydration | generated representation wins | source chunk text and source citation are returned |
| Persistent index | create → retrieve → close | no in-memory-only APIs are used |

## Failure Behavior

- No vector support: fail before index construction with the existing vectors/FAISS diagnostic.
- Invalid channel syntax or unsupported kind/mode: fail before any search.
- Empty index: return no hits.
- Invalid `overfetch`, `limit`, or `rankConstant`: fail with the parameter name.
- Missing source parent at hydration: fail with its parent key.
- Dimension mismatch from Bleve: propagate its clear mapping error.

## Intern Review Guide

Start with `bleve-rag.js`: its mapping stores parent identity, citation coordinates, and representation kind. Read the vector branch of `searchChannel()` next; this is where pre-filtering belongs. Then compare its `retrieve()` implementation with `rag.js` `parentRrf()`—the storage backends differ, but the parent-RRF invariants should agree.

Review behavior through `vector_selftest.js` before inspecting live models. The deterministic hash embedder proves request composition and ranking only. The later real-corpus experiment uses Ollama `nomic-embed-text` and must record latency, dimensions, cache state, and index bytes separately.

## References

- `TRANSCRIPT-RAG-SUMMARIZATION` design document: source/representation schemas and experiment matrix.
- `TRANSCRIPT-RAG-REPRESENTATION-INDEX` ticket: mapping and persistence decisions.
- goja-bleve v0.0.6 README, Vector / KNN support: `knnWithFilter` and per-KNN IVF options.
