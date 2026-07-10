---
Title: Experiment matrix and acceptance criteria
Ticket: TRANSCRIPT-RAG-SUMMARIZATION
Status: active
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: Controlled comparison matrix for raw chunks, summaries, synthetic questions, and fused multi-representation retrieval.
LastUpdated: 2026-07-10T16:54:31.056144381-04:00
WhatFor: Define controlled retrieval variants, fixed variables, measurements, report format, and exit criteria before running live experiments.
WhenToUse: Use when implementing evaluation commands, preparing a corpus, running experiments, or deciding whether summaries improve retrieval.
---

# Experiment matrix and acceptance criteria

## Goal

Determine whether generated summaries and synthetic questions improve transcript retrieval over raw source chunks, and quantify their cost. Each experiment changes only the enabled representations and retrieval channels while holding corpus, source units, chunking, embedding model, candidate window, fusion constant, judgments, and evaluation code fixed.

## Context

Summary-assisted retrieval has several independent effects: it changes vocabulary, compresses detail, creates additional index records, adds generation cost, and changes the number of candidates associated with each parent chunk. The experiment must isolate representation kinds and deduplicate by parent within a channel before fusion. Otherwise an improvement could be caused only by record multiplicity.

Use the existing metric definitions: precision@k, recall@k, hit-rate@k, MRR, and nDCG. Add elapsed build time, generation time, embedding time, query latency, cache hit rate, representation counts, vector count, and index bytes.

## Fixed variables

- exact minitrace corpus fingerprint;
- exact relevance dataset and version;
- AgentsView-style unit policy;
- goja-text revision, chunk strategy, budget, and overlap;
- summarizer profile, model, prompt hash, output schema, and decoding configuration;
- embedding provider, model, dimensions, and normalization;
- Bleve mapping version and vector settings;
- query set, `limit`, overfetch window, and RRF rank constant;
- collapse policy under comparison.

## Primary experiment matrix

| ID | Indexed representations | Search channels | Purpose |
|---|---|---|---|
| E0 | raw | raw lexical + raw vector | Required baseline |
| E1 | summary | summary lexical + summary vector | Test compression/normalization alone |
| E2 | raw + summary | raw lexical/vector + summary lexical/vector | Test complementary summary signal |
| E3 | raw + question | raw lexical/vector + question lexical/vector | Test query-language expansion |
| E4 | raw + summary + question | all lexical/vector channels | Test full representation set |
| E5 | structured fields rendered separately | per-field vector channels | Optional diagnostic after E0-E4 |

Run E0-E4 first. E5 is justified only if structured summaries help and the experiment needs to identify which fields contribute.

For each representation set, run both collapse modes:

- `chunk`: one result per exact source range;
- `unit`: one result per conversational unit.

Do not tune parameters independently for each variant during the first pass. If a second tuning pass is performed, report it separately.

## Query strata

Tag each judgment/query with one dominant stratum:

- factual detail;
- decision or rationale;
- problem or failure;
- action or next step;
- artifact, file, command, API, or identifier;
- broad topical recall;
- wording mismatch between query and transcript.

Report aggregate metrics and per-stratum metrics. Summary representations are expected to behave differently across these categories.

## Report schema

```javascript
{
  schema: "transcript-rag-experiment-report/v2",
  experimentId: "E2",
  generationId: "...",
  corpusFingerprint: "sha256:...",
  planFingerprint: "sha256:...",
  representations: ["raw", "summary"],
  channels: ["raw.lexical", "raw.vector", "summary.lexical", "summary.vector"],
  collapse: "chunk",
  counts: {
    rows: 0, units: 0, chunks: 0,
    raw: 0, summaries: 0, questions: 0,
    vectors: 0
  },
  timingMs: {
    chunking: 0, generation: 0, embedding: 0, indexing: 0,
    queryMean: 0, queryP95: 0
  },
  cache: { hits: 0, misses: 0, invalid: 0 },
  storageBytes: 0,
  metrics: { /* aggregate and by stratum */ },
  failures: [],
  environment: {
    gojaTextCommit: "d03176e",
    summarizer: {},
    embedder: {},
    index: {}
  }
}
```

## Correctness acceptance criteria

All of the following must pass before comparing quality:

- every chunk text is an exact slice of one unit at its byte and rune ranges;
- every representation resolves to an existing parent chunk;
- every raw representation equals its parent text;
- generated records are marked as non-evidence;
- every final hit contains hydrated raw text and a valid transcript citation;
- a channel contributes at most once per collapse key to RRF;
- representation-kind filters exclude all other kinds;
- identical plan and corpus reuse a valid active generation;
- any identity-affecting change produces a different cache or generation fingerprint;
- offline runs are deterministic.

## Quality and operational acceptance criteria

The work is complete when:

- E0-E4 have machine-readable reports for both collapse policies;
- aggregate and per-stratum metrics are presented with raw deltas from E0;
- at least one trace per variant explains channel ranks, fused score, parent collapse, and hydrated evidence;
- generation, embedding, index-size, and latency costs are reported;
- failures and invalid outputs are counted rather than discarded;
- results are reproducible from ticket-local scripts and documented commands;
- a recommendation is based on measurements, including a recommendation to retain raw-only if generated representations do not justify their cost.

No fixed metric improvement is required in advance. This is an experiment, and a negative result is valid. Do not select summary-assisted retrieval merely because the feature was implemented.

## Minimum test fixtures

Create deterministic transcript fixtures containing:

- a decision expressed without the likely query wording;
- a precise file path or command that a summary might omit;
- a failure and its resolution;
- multiple questions derived from one chunk;
- Unicode text spanning byte/rune offsets;
- two relevant chunks in the same unit;
- irrelevant chunks with vocabulary overlap.

The fixture summarizer returns predeclared structured JSON keyed by parent content hash. It must not call an external model.

## Execution protocol

```text
1. Validate corpus and judgments.
2. Build or reuse source chunks once for the fixed chunk plan.
3. Materialize/cache all representations once for the fixed generator plan.
4. Build a separate immutable index generation for each experiment variant.
5. Run the identical ordered query set.
6. Save machine-readable report and human-readable top-hit trace.
7. Run invariants and compare fingerprints.
8. Append the exact command, result path, and observations to the diary.
```

## Result table template

| Experiment | Collapse | Recall@5 | MRR | nDCG@5 | Query p95 | Build time | Index bytes | Notes |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| E0 | chunk | | | | | | | |
| E1 | chunk | | | | | | | |
| E2 | chunk | | | | | | | |
| E3 | chunk | | | | | | | |
| E4 | chunk | | | | | | | |
| E0 | unit | | | | | | | |
| E1 | unit | | | | | | | |
| E2 | unit | | | | | | | |
| E3 | unit | | | | | | | |
| E4 | unit | | | | | | | |

## Related

- [Architecture and implementation guide](../design-doc/01-summarization-representation-architecture-and-implementation-guide.md)
- [Implementation diary](./01-implementation-diary.md)
- [Ticket index](../index.md)
