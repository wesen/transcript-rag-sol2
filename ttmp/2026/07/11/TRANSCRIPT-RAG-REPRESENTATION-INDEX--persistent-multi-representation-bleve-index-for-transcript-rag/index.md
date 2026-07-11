---
Title: Persistent multi-representation Bleve index for transcript RAG
Ticket: TRANSCRIPT-RAG-REPRESENTATION-INDEX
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
Summary: Hard-cut the persistent transcript-RAG store from one document per chunk to one document per raw, summary, or question representation, with filtered channels, parent-aware fusion, and raw-evidence hydration.
LastUpdated: 2026-07-11T16:53:11.961581841-04:00
WhatFor: Track the design and implementation of the persistent retrieval layer needed to evaluate summary-derived transcript representations safely.
WhenToUse: Read before changing the Bleve mapping, generation manifest, persistent search commands, representation indexing, retrieval channels, or evidence hydration.
---

# Persistent multi-representation Bleve index for transcript RAG

## Overview

This ticket is the persistent-index phase that follows `TRANSCRIPT-RAG-SUMMARIZATION`. The preceding ticket produces source-preserving chunks, raw/summary/question records, a local Geppetto summarizer, and a validated content-addressed cache. The legacy persistent Bleve implementation still indexes one document per source chunk and uses v1 pipeline and manifest contracts; it cannot measure the new representations independently.

This work replaces that persistent layer in one hard cut. It will store one Bleve document per representation, filter every retrieval channel by representation kind, collapse repeated generated records by their parent before fusion, and return raw transcript text as the final evidence. There is no compatibility layer for `bleve-transcript-v1`, `transcript-rag-generation/v1`, old `rag.pipeline()` callers, or existing generation directories.

## Key Links

- [Architecture and implementation guide](./design-doc/01-persistent-representation-index-design-and-implementation-guide.md)
- [Implementation diary](./reference/01-implementation-diary.md)
- [Previous generation and caching ticket](../../10/TRANSCRIPT-RAG-SUMMARIZATION--multi-representation-transcript-rag-with-summaries/index.md)

## Status

Current status: **active**

## Binding decisions

- Store each `transcript-rag-representation/v2` record as its own Bleve document; raw source chunks remain separately available for hydration.
- Use explicit representation-kind filters for every lexical or vector channel.
- Make channel-local parent collapse precede cross-channel reciprocal-rank fusion.
- Include mapping version, enabled channels, collapse level, retrieval policy, source plan, representation generator identity, and embedding identity in the v2 generation fingerprint.
- Fail on an orphaned representation, missing raw source chunk, vector-dimension mismatch, or indexed-count mismatch. Do not activate a partial generation.

## Topics

- rag
- javascript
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
