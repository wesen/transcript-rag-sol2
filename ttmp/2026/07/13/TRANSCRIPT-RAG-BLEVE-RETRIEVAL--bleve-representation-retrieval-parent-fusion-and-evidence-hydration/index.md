---
Title: Bleve representation retrieval, parent fusion, and evidence hydration
Ticket: TRANSCRIPT-RAG-BLEVE-RETRIEVAL
Status: active
Topics:
    - javascript
    - rag
    - transcripts
    - vector-search
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: abs:///home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/bleve-rag.js
      Note: Persistent representation index and target retrieval adapter.
    - Path: abs:///home/manuel/code/wesen/2026-07-09--transcript-rag-sol2/ttmp/2026/07/10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/scripts/playground/verbs/lib/rag.js
      Note: In-memory reference for parent-aware RRF and source hydration semantics.
ExternalSources: []
Summary: Implement persistent multi-representation retrieval with correct vector filtering, parent-aware RRF, collapse, and source evidence hydration.
LastUpdated: 2026-07-13T15:38:14.649097679-04:00
WhatFor: Provide a JavaScript-first, independently testable retrieval path for transcript RAG experiments.
WhenToUse: Read before changing persistent channel retrieval, ranking, or result evidence behavior.
---

# Bleve representation retrieval, parent fusion, and evidence hydration

## Overview

The persistent representation index stores raw, summary, and synthetic-question documents independently, but it only exposes primitive per-kind searches. This ticket adds retrieval orchestration: run named channels, deduplicate derived documents by source parent inside every channel, fuse source-parent ranks, and hydrate original transcript evidence after ranking.

Generated representation text is diagnostic retrieval material, never evidence. A returned hit must carry the raw source chunk and citation even when a summary or synthetic question produced its winning score.

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- javascript
- rag
- transcripts
- vector-search

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Structure

- design/ - Architecture and design documents
- reference/ - Prompt packs, API contracts, context summaries
- playbooks/ - Command sequences and test procedures
- scripts/ - Temporary code and tooling
- various/ - Working notes and research
- archive/ - Deprecated or reference-only artifacts
