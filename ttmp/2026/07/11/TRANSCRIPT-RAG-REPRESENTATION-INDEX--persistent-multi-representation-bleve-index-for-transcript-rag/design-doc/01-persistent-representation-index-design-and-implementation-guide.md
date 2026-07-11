---
Title: Persistent representation index design and implementation guide
Ticket: TRANSCRIPT-RAG-REPRESENTATION-INDEX
Status: active
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: abs:///home/manuel/code/wesen/go-go-golems/goja-bleve/cmd/goja-bleve/help/topics/02-js-api-reference.md
      Note: Query and mapping primitives used by the design
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/bleve-rag.js
      Note: V1 one-document-per-chunk adapter to replace
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/generations.js
      Note: V1 generation lifecycle to replace
    - Path: repo://ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/rag.js
      Note: V2 source chunk and representation producer feeding the new persistent store
ExternalSources: []
Summary: Intern-facing design for a v2 persistent Bleve representation index that stores raw, summary, and question records separately, supports exact kind-filtered channels, and hydrates final hits from source evidence.
LastUpdated: 2026-07-11T16:53:12.042768399-04:00
WhatFor: Define the data model, JavaScript adapter API, generation identity, retrieval contract, validation matrix, and implementation order for persistent multi-representation transcript retrieval.
WhenToUse: Read before implementing the v2 Bleve mapping or touching generation lifecycle, retrieval fusion, evaluation, or source-evidence semantics.
---


# Persistent representation index design and implementation guide

## Executive Summary

The completed summary-generation checkpoint creates correct in-memory representation records, but the persistent store still uses `bleve-transcript-v1`: one document per source chunk, old chunk fields, and lexical/vector search without a representation-kind boundary. This guide defines a replacement `bleve-representations-v2` adapter and `transcript-rag-generation/v2` manifest. The adapter indexes raw, summary, and question records independently while retaining a source-chunk catalog for evidence hydration.

The design separates three responsibilities that the v1 implementation conflates: indexing one representation, searching one explicitly named channel, and combining several channel result lists. The storage adapter owns the first two. The retrieval component owns parent collapse, reciprocal-rank fusion, deterministic tie-breaking, and raw-source hydration.

## Problem Statement

The v1 store under the previous ticket has one document per chunk and exposes storage-owned `unit-rrf`. The v2 `rag.js` producer now emits source chunks plus raw, summary, and question representation records, but the persistent index has no path for those objects. Concatenating generated text into the old chunk document would lose provenance, prevent raw-only and summary-only experiments, and let question multiplicity distort ranking.

## Proposed Solution

The v2 generation has a manifest, one filtered Bleve index, and a source catalog:

```text
generation directory
  manifest.json                  # transcript-rag-generation/v2
  index.bleve                    # one document per RepresentationRecord
  source-chunks.json             # key -> immutable SourceChunk for hydration
```

```mermaid
flowchart LR
  A[Source chunk] --> B[Raw representation]
  A --> C[Summary representation]
  A --> D[Question representations]
  B --> E[Bleve documents]
  C --> E
  D --> E
  E --> F[Kind-filtered lexical/vector channels]
  F --> G[Parent collapse and RRF]
  G --> H[Source catalog hydration]
```

Each Bleve document uses the representation key as its ID and stores `text`, `representationKind`, `parentChunkKey`, `parentUnitKey`, source citation fields, `textHash`, `generatorFingerprint`, and a cosine `embedding`. The generation catalog retains exact raw source text and citations. A generated representation is never returned as the evidence object.

The storage API is intentionally narrow:

```javascript
const index = bleveRepresentations.create({ path, embedder });
index.indexRepresentations(representations);
index.searchChannel({ kind: "summary", mode: "vector", query, overfetch: 100 });
```

Every `searchChannel` query includes an exact term filter on `representationKind`. Lexical search combines that filter with `bleve.match(query).field("text")`; vector search uses the same filter as the normal query portion of the KNN request. The focused vector test must prove the filter constrains candidates in the installed provider.

The retrieval component, rather than the storage adapter, combines channels:

```text
for each channel:
    hits = index.searchChannel(channel.kind, channel.mode, query, overfetch)
    keep first hit for each parent at the configured collapse level
    add 1 / (rankConstant + rank) once for each parent/channel pair

sort fused parents by score then stable key
hydrate each chosen parent from source-chunks.json
```

The manifest counts rows, units, source chunks, total representations, per-kind representations, and indexed representations. Its fingerprint covers source and chunk strategy, goja-text version, representation generators, renderer/cache schema, embedding identity, mapping version, channels, collapse level, fusion settings, and evaluation identity.

## Design Decisions

- **One document per representation:** Independent indexing and ablation require a distinct document identity for raw, summary, and question text.
- **One physical index with exact filters:** This keeps generation lifecycle and embedding identity centralized while preserving explicit channel boundaries.
- **Generation-local source catalog:** Hydration requires immutable raw evidence by parent key even when a generated record wins retrieval.
- **Storage searches a single channel:** Cross-channel fusion belongs outside storage so diagnostics and experiment definitions remain visible.
- **No v1 compatibility:** v1 manifests and commands represent the wrong indexed unit; wrappers would hide mixed behavior.

## Alternatives Considered

- **Concatenate all texts into one chunk document:** Rejected because provenance and controlled ablation are lost.
- **One physical index per kind:** Deferred; one mapping plus exact filters is simpler until measurements prove separation is needed.
- **Native Bleve RRF:** Rejected because it cannot perform required parent-local deduplication with cross-kind diagnostics.
- **Hydrate from generated text:** Rejected because generated text is not transcript evidence.

## Implementation Plan

1. Replace the v1 Bleve adapter with the v2 document mapping, `indexRepresentations`, and filtered `searchChannel` primitives.
2. Add deterministic vector-host tests for kind isolation, idempotent upsert, normalized hits, and KNN filtering.
3. Replace the generation lifecycle with manifest v2, source catalog persistence, representation counts, and strict failure/reuse rules.
4. Replace persistent commands with `rag.experiment()`, explicit representation selection, and v2 plans.
5. Implement channel parsing, parent collapse, RRF, deterministic ties, and raw hydration.
6. Replace old vector/lifecycle tests and run deterministic then live embedding smokes.
7. Record per-channel metrics and run the controlled representation experiment matrix.

## Open Questions

- Should the first command accept arbitrary channel lists or a fixed named experiment set? The design prefers explicit lists with validation.
- Should chunk or unit be the first default collapse level? Chunk is the initial safer default because it preserves the narrowest evidence span.
- Does the current goja-bleve KNN builder preserve a Boolean kind filter? The vector test must establish this before evaluation.

## References

- Previous summarization ticket: `ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/`
- V2 representation producer: `.../scripts/playground/verbs/lib/rag.js`
- V1 adapter to replace: `.../scripts/playground/verbs/lib/bleve-rag.js`
- V1 lifecycle to replace: `.../scripts/playground/verbs/lib/generations.js`
- goja-bleve API: `/home/manuel/code/wesen/go-go-golems/goja-bleve/cmd/goja-bleve/help/topics/02-js-api-reference.md`
