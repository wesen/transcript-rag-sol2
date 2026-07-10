---
Title: Summarization representation architecture and implementation guide
Ticket: TRANSCRIPT-RAG-SUMMARIZATION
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
    - Path: abs:///home/manuel/workspaces/2026-07-10/goja-text-chunking/goja-text/pkg/chunking/module.go
      Note: Provider exports and strict JavaScript option/result boundary
    - Path: abs:///home/manuel/workspaces/2026-07-10/goja-text-chunking/goja-text/pkg/xgoja/providers/text/doc/chunking-api-reference.md
      Note: Unmerged goja-text JavaScript chunking API targeted by the new adapter
    - Path: repo://ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/bleve-rag.js
      Note: Baseline persistent lexical/vector index and unit-RRF implementation being replaced
    - Path: repo://ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/evaluation.js
      Note: Baseline retrieval metrics reused by the experiment matrix
    - Path: repo://ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/generations.js
      Note: Baseline immutable generation lifecycle and fingerprint validation
    - Path: repo://ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/rag.js
      Note: Baseline source, unit, chunk, builder, identity, and in-memory retrieval contracts being replaced
ExternalSources: []
Summary: Intern-ready design for replacing the baseline chunk-to-index pipeline with source-preserving chunking, generated representations, multi-channel retrieval, fusion, hydration, caching, and evaluation.
LastUpdated: 2026-07-10T16:54:30.913186251-04:00
WhatFor: Specify the replacement JavaScript pipeline, data contracts, retrieval behavior, implementation order, and validation strategy for summary-assisted transcript RAG.
WhenToUse: Read before implementing any task in TRANSCRIPT-RAG-SUMMARIZATION or reviewing its schema and retrieval decisions.
---


# Summarization representation architecture and implementation guide

## Executive Summary

The baseline playground transforms transcript rows into conversational units, chunks those units, embeds each chunk, and stores one Bleve document per chunk. This design adds a first-class representation stage between chunking and embedding. A representation is text derived from one source chunk for a specific retrieval purpose. The initial representation kinds are `raw`, `summary`, and `question`.

The implementation remains JavaScript-first. `go-minitrace` loads transcript turns, the unmerged goja-text `chunking` module produces exact source ranges, Geppetto generates structured summaries and synthetic questions, and goja-bleve indexes lexical text and vectors. New Go code is out of scope unless the generated host cannot expose the local goja-text provider without it or measurements show that a reusable tokenizer or storage primitive cannot be expressed adequately in JavaScript.

The critical correctness rule is that generated text never replaces source evidence. Every representation points to a stable parent chunk. Retrieval may match a summary or question, but the returned evidence is the raw chunk plus its transcript citation. This makes retrieval experiments inspectable and prevents model-generated statements from being presented as transcript quotations.

## Scope and non-goals

In scope:

- replace rune windows with source-preserving goja-text chunking;
- define immutable source chunks and generated representation records;
- generate structured summaries and synthetic questions through Geppetto JavaScript;
- cache generation results by complete content and configuration identity;
- index each representation kind independently;
- perform per-channel retrieval, reciprocal-rank fusion, parent collapse, and evidence hydration;
- compare retrieval quality, latency, storage, and generation cost across controlled variants.

Not in scope for the first iteration:

- a production service or HTTP API;
- answer generation over retrieved evidence;
- distributed indexing or concurrent workers;
- compatibility with the current builder, plan schema, Bleve layout, or generation directory;
- a universal summarization ontology;
- training or fine-tuning an embedding model;
- treating summaries as authoritative evidence.

## Existing system

The baseline implementation is contained in the previous ticket's `scripts/playground` tree. The important files are:

- `verbs/lib/rag.js`: sources, transcript units, rune/whole chunkers, embeddings, the fluent builder, fingerprints, and an in-memory cosine index;
- `verbs/lib/bleve-rag.js`: one Bleve document per chunk, lexical/vector/native-RRF search, and unit-level collapse;
- `verbs/lib/generations.js`: immutable generation directories, manifests, validation, activation, and retirement;
- `verbs/lib/evaluation.js`: versioned relevance judgments and precision, recall, hit-rate, MRR, and nDCG;
- `verbs/lib/embedder-profiles.js`: selection and identity of real and deterministic embedding profiles.

The baseline pipeline is conceptually:

```text
source rows -> transcript units -> chunks -> embeddings -> index -> ranked units
```

Its primary limitation is that a chunk has only one searchable text. A long transcript passage may contain the answer but use vocabulary different from the query. A structured summary can normalize decisions, problems, actions, and artifacts. Synthetic questions can express likely query language. Separate representations allow these hypotheses to be measured independently.

## Replacement architecture

```mermaid
flowchart LR
    A[Minitrace rows] --> B[Transcript units]
    B --> C[goja-text source spans]
    C --> D[Source chunks]
    D --> E1[Raw representation]
    D --> E2[Structured summary]
    D --> E3[Synthetic questions]
    E2 --> F[Content-addressed generation cache]
    E3 --> F
    E1 --> G1[Raw lexical/vector channel]
    E2 --> G2[Summary lexical/vector channel]
    E3 --> G3[Question lexical/vector channel]
    G1 --> H[RRF by parent identity]
    G2 --> H
    G3 --> H
    H --> I[Collapse parent chunks/units]
    I --> J[Hydrate raw chunk and citation]
    J --> K[Evaluation report]
```

The pipeline owns two distinct products:

1. **Evidence records** preserve source text, source coordinates, transcript membership, and citation identity.
2. **Retrieval representations** contain searchable text and provenance pointing to exactly one evidence record.

This separation permits new representation kinds without changing citation semantics.

## Core terminology and invariants

### Transcript row

A normalized row has `session_id`, `turn_index`, `role`, and `content`. Rows are ordered by session and turn index before units are constructed.

### Transcript unit

A unit groups rows according to a conversational policy. The existing AgentsView-style policy emits each user turn as one unit and groups assistant turns until the next user turn. A unit records exact offsets for its member turns.

### Source chunk

A source chunk is an immutable range within one unit. It has exact byte and rune offsets and a content hash. Overlap may cause two chunks to cover some of the same source, but each chunk range must itself slice exactly from `unit.content`.

### Representation

A representation is an immutable searchable record derived from one source chunk. Its `kind` determines how its text was produced. Multiple questions are separate representation records so each can rank independently.

### Required invariants

- `chunk.content === unit.content` sliced by the declared source range;
- every representation has one existing `parentChunkKey`;
- a raw representation's text equals its parent chunk content;
- generated representations retain the parent citation but are marked `evidence: false`;
- representation keys are deterministic for identical inputs and generation configuration;
- changing source, chunking, summarizer, prompt, output schema, representation selection, embedding model, or index mapping changes the relevant fingerprint;
- fusion operates on representation rankings but aggregates by parent identity;
- final returned evidence is loaded from the source chunk, never copied from generated text.

## Data contracts

Use plain JavaScript records at module boundaries. Validate required properties immediately and reject unknown enum values. The following field names are the intended v2 contract; compatibility aliases must not be added.

### SourceChunk

```javascript
{
  schema: "transcript-rag-source-chunk/v2",
  key: "chunk:v2/<unit-digest>/<ordinal>",
  unitKey: "unit:v1/...",
  sessionId: "...",
  chunkIndex: 0,
  byteStart: 0,
  byteEnd: 814,
  runeStart: 0,
  runeEnd: 808,
  text: "exact source text",
  textHash: "sha256:...",
  headingPath: [],
  memberOrdinals: [12, 13],
  citation: {
    sessionId: "...",
    ordinalStart: 12,
    ordinalEnd: 13,
    anchorOrdinal: 12
  },
  chunking: {
    name: "goja-text-recursive-v1",
    spec: { /* normalized goja-text result Spec */ }
  }
}
```

### StructuredSummary

The summarizer must return strict JSON with arrays rather than prose sections whose boundaries need reparsing:

```javascript
{
  schema: "transcript-rag-summary/v1",
  abstract: "Concise factual account of the passage.",
  decisions: ["..."],
  problems: ["..."],
  actions: ["..."],
  artifacts: ["file paths, commands, APIs, identifiers"],
  questions: ["unresolved questions stated in the passage"],
  keywords: ["..."]
}
```

Empty categories are empty arrays. The model must not emit facts unsupported by the chunk. Parsing, schema validation, and retry policy belong in the summarizer component. The indexable summary text is rendered deterministically from this object; preserve the JSON object separately for diagnostics.

### RepresentationRecord

```javascript
{
  schema: "transcript-rag-representation/v2",
  key: "representation:v2/<parent-digest>/<kind>/<ordinal>",
  parentChunkKey: "chunk:v2/...",
  parentUnitKey: "unit:v1/...",
  sessionId: "...",
  kind: "raw" | "summary" | "question",
  ordinal: 0,
  text: "text submitted to lexical and embedding indexes",
  textHash: "sha256:...",
  evidence: true | false,
  citation: { /* copied source locator for diagnostics */ },
  generator: null | {
    provider: "...",
    model: "...",
    profile: "...",
    promptHash: "sha256:...",
    schema: "transcript-rag-summary/v1",
    settingsFingerprint: "sha256:..."
  }
}
```

## Source-preserving chunking with goja-text

The new chunker adapter uses `require("chunking")`. The module currently exists on goja-text PR #10 and is not merged. The generated xgoja host must explicitly include that provider or use a workspace/local replacement during development. Record the goja-text commit in every experiment report.

The first adapter should call `chunking.recursive` with a rune budget. Transcript content is not guaranteed to be Markdown, but the fallback chain remains useful because paragraph and line structure are preserved before rune splitting:

```javascript
const text = require("chunking");

function sourcePreservingChunks(unit, options) {
  const result = text.recursive(unit.content, {
    maxUnits: options.maxRunes,
    measure: "runes",
    levels: ["markdownSections", "markdownBlocks", "paragraphs", "lines", "runes"],
    overlap: { unit: "spans", value: options.overlapSpans },
    oversized: "error",
    atomic: ["fenced_code"]
  });

  return result.Chunks.map((chunk, index) =>
    makeSourceChunk(unit, chunk, index, result.Spec));
}
```

Go-backed results use PascalCase fields such as `Chunks`, `StartByte`, `EndByte`, `StartRune`, `EndRune`, `Text`, `HeadingPath`, and `Spec`. JavaScript option objects use lower camel case and reject unknown keys.

If an exact tokenizer becomes available, segment first and call `packWeighted`. The caller computes the weight of each complete span with the production tokenizer. Do not label rune counts as token counts.

## Fluent JavaScript API

Replace the current builder rather than extending it compatibly. The v2 builder makes representations and retrieval explicit:

```javascript
const app = rag.experiment()
  .source(rag.sources.minitraceFile(input))
  .units(rag.units.agentsViewRuns())
  .chunks(rag.chunks.gojaTextRecursive({ maxRunes: 1800, overlapSpans: 1 }))
  .representations(rag.representations.compose(
    rag.representations.raw(),
    rag.representations.structuredSummary({ profile: "summarizer-v1" }),
    rag.representations.syntheticQuestions({ count: 4 })
  ))
  .embedding(rag.embeddings.fromProfile("nomic-embed-text"))
  .storage(rag.storage.bleve({ root: output }))
  .retrieval(rag.retrieval.rrf({
    channels: ["raw.lexical", "raw.vector", "summary.vector", "question.vector"],
    rankConstant: 60,
    collapse: "chunk",
    hydrate: "raw"
  }))
  .evaluation(rag.evaluation.dataset(judgments));

const plan = app.plan();
const generation = app.build();
const result = generation.search("What decision was made?", { limit: 10 });
```

Component method contracts:

- source: `describe()`, `load()`;
- units: `describe()`, `apply(rows)`;
- chunks: `describe()`, `apply(units)`;
- representations: `describe()`, `generate(chunks, context)`;
- embedding: `describe()`, `embed(text)`, `embedBatch(texts)`;
- storage: `describe()`, `build(evidence, representations, embedding)`;
- retrieval: `describe()`, `search(index, query, options)`;
- evaluation: `describe()`, `run(searcher)`.

The plan schema becomes `transcript-rag-plan/v2`. Delete old builder names and update all scripts and fixtures in one commit. Do not accept v1 plans.

## Geppetto summarization component

Resolve inference settings through the current wrapper-first API, build one agent, and create one independent session per chunk. Independent sessions prevent previous chunks from contaminating later summaries.

```javascript
const gp = require("geppetto");

function geppettoSummarizer(options) {
  const settings = gp.inferenceProfiles.resolve(options.profile);
  const agent = gp.agent()
    .name("transcript-rag-summarizer")
    .inference(settings)
    .runDefaults({ timeoutMs: options.timeoutMs })
    .build();

  return {
    describe: () => normalizedGeneratorIdentity(settings, options),
    summarize(chunk) {
      const session = agent.session().id(`summary-${digest(chunk.key)}`).build();
      try {
        const result = session.next()
          .system(SUMMARY_SYSTEM_PROMPT)
          .user(renderSummaryRequest(chunk))
          .run();
        return validateSummary(JSON.parse(result.text()));
      } finally {
        session.close();
      }
    }
  };
}
```

The exact public API is `gp.inferenceProfiles.resolve`, `gp.agent().inference(...).build()`, `agent.session().id(...).build()`, and `session.next().system(...).user(...).run()`. The returned `RunResult.text()` provides the assistant output.

Use a deterministic fixture summarizer in self-tests. Live model tests must be separate smoke scripts, record profile/provider/model identity, and never be required for offline validation.

## Cache and generation identity

Generated representations are expensive and may vary across model or prompt changes. Cache entries must be content-addressed. A summary cache key is the fingerprint of:

```javascript
{
  schema: "transcript-rag-representation-cache-key/v1",
  parentTextHash,
  representationKind,
  generator: {
    provider,
    model,
    profile,
    settingsFingerprint,
    promptHash,
    outputSchema,
    decoding
  }
}
```

The experiment generation fingerprint additionally includes source plan, unit strategy, chunk strategy and goja-text revision, enabled representation kinds, renderer versions, embedding identity, Bleve mapping version, retrieval channels, fusion settings, and evaluation dataset version.

Cache writes use temporary files followed by atomic rename. Invalid JSON or schema-invalid cached values are treated as corruption and regenerated; record the event in diagnostics. Never silently reuse a cache entry whose identity is incomplete.

## Bleve index layout

Replace the current single-document mapping. Store one document per `RepresentationRecord`. Required stored fields are:

- `text`;
- `representationKind`;
- `parentChunkKey`;
- `parentUnitKey`;
- `sessionId`;
- source ordinals and anchor;
- `textHash`;
- `generatorFingerprint` where applicable;
- `embedding`.

Channel searches must include an exact `representationKind` filter. This prevents a summary-only experiment from accidentally retrieving raw or question documents. The storage adapter exposes a primitive ranked search per `{ kind, mode }`; the retrieval component owns cross-channel fusion.

## Retrieval, fusion, collapse, and hydration

Run each configured channel independently with the same overfetch window. Convert each hit to a normalized candidate containing channel, original rank, raw score, representation key, parent chunk key, and parent unit key.

Reciprocal-rank fusion for parent `p` is:

```text
RRF(p) = sum over channels c containing p of 1 / (k + rank_c(p))
```

Within each channel, collapse duplicate representations to the configured parent before adding the channel contribution. Otherwise four synthetic questions from one chunk could contribute four times to one channel. Across different channels, contributions are intentionally additive.

Pseudocode:

```text
for each channel:
    hits = search(channel, query, overfetch)
    channelParents = first hit for each collapse key
    for each parent hit at channel rank r:
        candidate[parent].score += 1 / (rankConstant + r)
        candidate[parent].components[channel] = hit

sort candidates by fused score, then stable parent key
take limit
for each candidate:
    load parent SourceChunk
    attach raw text and citation as evidence
```

Return both the hydrated evidence and component diagnostics. A reviewer must be able to see whether a result was retrieved through raw lexical text, a summary vector, or a synthetic question.

## Failure handling

- Invalid source UTF-8 or range mismatch: fail the build.
- goja-text oversized chunk under `oversized: "error"`: fail and report the unit key.
- Generation timeout/provider error: record a structured failure; default experiment policy is fail-fast, not partial activation.
- Invalid summary JSON: one explicitly configured repair retry is permitted; if still invalid, fail the build.
- Embedding dimension mismatch: fail before opening or activating an index.
- Empty vector results from a non-empty persistent index: fail with the existing FAISS/Scorch diagnostic.
- Cache corruption: quarantine or overwrite the entry and record a diagnostic.
- Missing parent during hydration: treat the generation as invalid and fail search.

## Implementation sequence

1. Copy the runnable playground into this ticket's `scripts/playground` directory so experiments are isolated.
2. Update the generated xgoja host specification to include goja-text's chunking provider at the unmerged revision.
3. Replace `pipeline()` with `experiment()` and create the v2 plan. Remove old builder methods and update offline self-tests.
4. Implement `SourceChunk` creation from goja-text absolute ranges. Add losslessness, UTF-8, overlap, and citation tests.
5. Implement representation schemas, deterministic renderers, raw representations, and fixture summary/question generators.
6. Implement Geppetto live generation and content-addressed cache storage.
7. Replace the Bleve mapping and generation manifest with v2 schemas. Index one document per representation.
8. Implement channel filtering, parent-aware RRF, collapse, evidence hydration, and explainable hit components.
9. Extend fixtures and evaluation reports with per-channel metrics, cost, latency, cache hits, representation counts, and storage size.
10. Run the experiment matrix, record exact commands and manifests, analyze results, and select defaults only after evidence exists.

Each step receives its own implementation commit when it leaves the repository in a validated state. Update the ticket diary and changelog after every step.

## Validation plan

Offline tests must cover:

- exact source slicing for ASCII, multi-byte Unicode, empty lines, and multi-turn units;
- deterministic keys and fingerprints;
- summary schema acceptance and rejection;
- one raw representation and N independent question representations per source chunk;
- cache hit, miss, prompt invalidation, model invalidation, and corruption recovery;
- Bleve filters that isolate representation kinds;
- channel-local parent deduplication before RRF;
- stable tie-breaking;
- collapse by chunk and by unit;
- hydration returning raw text even when a generated representation wins;
- generation activation only after counts and parent references validate;
- all evaluation metrics on deterministic fixtures.

Live smoke tests must cover one small minitrace fixture using a real summarizer and embedder profile. Record model identity, prompt hash, elapsed time, output counts, cache statistics, index size, and search results. Live tests are opt-in and must not be part of offline CI.

## Review guide for an intern

Begin with the old `rag.js` to understand rows, units, hashes, and current builder validation. Then read `bleve-rag.js` to understand stored fields, vector queries, and existing unit RRF. Read `generations.js` last to see activation semantics. The new implementation should preserve useful invariants from those files while replacing their public schemas.

Before writing code, run the existing smoke suites and save the output in the new ticket's `scripts/artifacts/baseline/` directory. After each implementation step, run focused self-tests first, then every offline smoke suite. Never edit the old ticket's scripts in place; they are the comparison baseline.

## Design decisions and rejected alternatives

### Separate representation records

Selected because each representation kind can be enabled, searched, scored, and evaluated independently. Concatenating raw text and summaries would obscure which text caused a hit and would spend embedding budget on duplicated content.

### Parent-aware fusion before evidence hydration

Selected because retrieval operates over many derived records while evaluation judgments refer to transcript units. Hydrating every representation before fusion would duplicate large source text in intermediate candidates and would not solve score inflation from multiple questions.

### JavaScript-first implementation

Selected because all required primitives are exposed through xgoja modules. Custom Go is justified only by a concrete missing reusable primitive or measured performance constraint. Convenience alone is insufficient.

### Hard-cut v2 schemas

Selected because the playground is unmerged and the new representation stage changes the conceptual model. Compatibility adapters would preserve ambiguous names such as `chunks` where the index now consumes representations.

## Open questions to answer experimentally

- Does structured summary embedding improve recall or nDCG for decision and artifact queries?
- Do synthetic questions improve short, user-shaped queries more than summaries do?
- Which fusion channels add independent value after parent collapse?
- Should collapse default to chunk or unit for long assistant runs?
- How many questions per chunk improve recall before storage and score-competition costs dominate?
- Does summarizing whole units versus source chunks improve global context enough to justify weaker citations?
- Which chunk budget and overlap produce the best quality/cost balance?
- Is model-specific token weighting necessary for the tested embedding and summarization models?

## References

- goja-text PR #10: `https://github.com/go-go-golems/goja-text/pull/10`
- Local goja-text API reference: `/home/manuel/workspaces/2026-07-10/goja-text-chunking/goja-text/pkg/xgoja/providers/text/doc/chunking-api-reference.md`
- Local goja-text user guide: `/home/manuel/workspaces/2026-07-10/goja-text-chunking/goja-text/pkg/xgoja/providers/text/doc/chunking-user-guide.md`
- Baseline design: `../../../../09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/design-doc/01-agentsview-rag-analysis-and-javascript-playground-design.md`
- Captured Geppetto API: previous ticket `scripts/artifacts/cli-help/pinocchio--geppetto-js-api-reference.txt`

## Problem Statement

<!-- Describe the problem this design addresses -->

## Proposed Solution

<!-- Describe the proposed solution in detail -->

## Design Decisions

<!-- Document key design decisions and rationale -->

## Alternatives Considered

<!-- List alternative approaches that were considered and why they were rejected -->

## Implementation Plan

<!-- Outline the steps to implement this design -->

## Open Questions

<!-- List any unresolved questions or concerns -->

## References

<!-- Link to related documents, RFCs, or external resources -->
