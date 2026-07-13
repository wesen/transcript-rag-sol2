---
Title: Self-contained Pi session ingestion for transcript RAG
Ticket: TRANSCRIPT-RAG-PI-INGESTION
Status: complete
Topics:
    - javascript
    - rag
    - transcripts
DocType: index
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: Self-contained, reproducible ingestion of selected Pi JSONL sessions into a normalized corpus archive for transcript RAG experiments.
LastUpdated: 2026-07-13T17:55:55.652679365-04:00
WhatFor: Keep transcript ingestion independent of sibling prototypes while preserving immutable source data and reproducible corpus identity.
WhenToUse: Read before building a corpus from Pi sessions or running representation experiments.
---


# Self-contained Pi session ingestion for transcript RAG

## Overview

This ticket creates the input boundary for the v2 transcript-RAG playground. It accepts the explicitly selected Pi JSONL directory, converts it with go-minitrace, records the source and generated artifact identities, validates the normalized archive, and gives later retrieval experiments one stable corpus input.

SQLite is not the authority in this design. Raw Pi JSONL remains immutable source evidence; go-minitrace archives are the normalized corpus artifact; each Bleve index is a disposable derived experiment output.

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- javascript
- rag
- transcripts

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
