---
Title: Multi-representation transcript RAG with summaries
Ticket: TRANSCRIPT-RAG-SUMMARIZATION
Status: active
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: Replace the baseline chunk-to-index transcript RAG pipeline with source-preserving chunking, generated summaries and questions, independent retrieval channels, evidence hydration, and controlled evaluation.
LastUpdated: 2026-07-10T16:54:30.837246127-04:00
WhatFor: Plan, implement, and evaluate summary-derived retrieval representations in the JavaScript transcript RAG playground.
WhenToUse: Start here before changing the playground pipeline, representation schema, Bleve mapping, generation cache, or retrieval evaluation.
---

# Multi-representation transcript RAG with summaries

## Overview

This ticket is the next implementation phase of `TRANSCRIPT-RAG-PLAYGROUND`. It replaces the direct `chunk -> embedding -> index` path with an explicit representation stage. Each source-preserving chunk can produce multiple independently indexed records: the raw text, a structured summary, and synthetic questions. Search runs against named channels, combines ranked lists, collapses results to their parent source chunk or transcript unit, and returns the original transcript text as evidence.

This is a hard-cut experimental design. There is no backwards-compatibility requirement because the baseline playground is not merged. Existing schemas, builder methods, index layouts, fixtures, and generation manifests may be replaced. The old implementation remains useful as evidence and as an evaluation baseline; it must not constrain the new public contract.

The chunking dependency is released. The design targets the `chunking` JavaScript module from goja-text `v0.1.2` (merge commit `f00f03ed23fccfefb8215716b7651b28ddb17874`, incorporating PR #10). Generated hosts pin that version while using the local checkout as an explicit development replacement.

## Key links

- [Architecture and intern implementation guide](./design-doc/01-summarization-representation-architecture-and-implementation-guide.md)
- [Experiment matrix and acceptance criteria](./reference/02-experiment-matrix-and-acceptance-criteria.md)
- [Implementation diary](./reference/01-implementation-diary.md)
- [Tasks](./tasks.md)
- [Changelog](./changelog.md)
- [Baseline playground ticket](../../09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/index.md)

## Binding decisions

- No backwards compatibility with `transcript-rag-plan/v1`, `rune-window-v1`, `bleve-transcript-v1`, or the current builder is required.
- Preserve source identity and exact citation ranges even when retrieval occurs through generated text.
- Store raw, summary, and question representations as separate records. Do not concatenate them into one embedding input for the first experiment.
- Fuse independent ranked channels, then collapse by parent source chunk or transcript unit.
- Hydrate final hits with raw transcript evidence; generated summaries are retrieval aids, not citations.
- Include summarizer, prompt, schema, representation set, chunker, embedder, and index configuration in generation identity.
- Keep all new experiments and scripts inside this ticket's `scripts/` directory.

## Topics

- rag
- javascript
- transcripts
- vector-search

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Dependency state

- Baseline code: complete ticket-local JavaScript playground under the 2026-07-09 ticket.
- goja-text chunking API: released as `v0.1.2`; generated hosts use the local released checkout as an explicit replacement.
- Geppetto JavaScript generation API: available through `require("geppetto")` using `inferenceProfiles`, `agent`, and session-centered execution.
- Bleve vector support: available through the existing generated xgoja vectors host.
- This ticket: design complete; implementation tasks open.
