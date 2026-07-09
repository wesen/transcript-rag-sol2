---
Title: AgentsView-inspired JavaScript transcript RAG playground
Ticket: TRANSCRIPT-RAG-PLAYGROUND
Status: complete
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: index
Intent: long-term
Owners: []
RelatedFiles:
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/rag.js
      Note: Fluent pipeline, transcript-unit, chunk, identity, diagnostic, and in-memory search contracts
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/bleve-rag.js
      Note: Persistent Bleve mapping and lexical, semantic, native-RRF, and unit-RRF retrieval
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/generations.js
      Note: Fingerprinted manifests and building, active, and retired generation lifecycle
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/evaluation.js
      Note: Versioned judgments and retrieval metric implementation
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/embedder-profiles.js
      Note: Geppetto profile selection and manifest identity validation shared by build, search, and evaluation
ExternalSources: []
Summary: Working JavaScript-first transcript RAG playground and intern guide derived from AgentsView, composed from go-minitrace, Geppetto, goja-bleve, and xgoja without custom Go.
LastUpdated: 2026-07-09T18:05:35.48074508-04:00
WhatFor: Understand, run, evaluate, and extend the ticket's transcript unit, chunking, embedding, search, generation, and retrieval-evaluation primitives.
WhenToUse: Start here when reviewing the ticket, running its smoke suites, adding a retrieval strategy, or deciding which experimental JavaScript contracts are ready to become reusable APIs.
---




# AgentsView-inspired JavaScript transcript RAG playground

## Overview

This ticket analyzes AgentsView’s transcript retrieval architecture and turns its useful invariants into an executable JavaScript playground. The implementation loads normalized minitrace turns, creates user and assistant-run units, chunks with stable offsets and citations, indexes lexical and profile-selected vectors in Bleve/FAISS, exposes four retrieval modes, manages immutable active generations, and evaluates results against graded unit judgments.

The complete baseline runs inside generated xgoja hosts. No custom Go code was needed. Persistent builds default to a ticket-local Geppetto/Ollama `nomic-embed-text` profile, while offline tests explicitly select a deterministic fixture. The tiny judgments remain plumbing fixtures, not a production quality benchmark.

## Key links

- [Intern analysis, architecture, API, and implementation guide](./design-doc/01-agentsview-rag-analysis-and-javascript-playground-design.md)
- [Chronological investigation and implementation diary](./reference/01-investigation-diary.md)
- [Runnable quickstart and command map](./README.md)
- [Task status](./tasks.md)
- [Implementation changelog](./changelog.md)
- [`scripts/`](./scripts/) — all captured help, fixtures, JavaScript modules, generated-host specs, and smoke scripts

## Status

Current status: **complete**. All implementation checkpoints and strict documentation validation have passed; the finalized bundle is ready for the last external action, reMarkable upload.

Implemented checkpoints:

- canonical plans, SHA-256 fingerprints, and structured diagnostics;
- stable unit/chunk identities, rune/byte offsets, anchors, and strategy contracts;
- persistent Bleve lexical/semantic search with native chunk RRF and explicit unit RRF;
- building/active/retired generation manifests with atomic `CURRENT` activation;
- versioned judgments, precision/recall/hit-rate/MRR/nDCG, JSON reports, and assertions.
- persisted Geppetto profile/provider/model/dimension identity reused consistently by build, search, and evaluation.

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

- `design-doc/` — architecture, API contracts, decisions, and implementation plan.
- `reference/` — detailed chronological diary and troubleshooting evidence.
- `scripts/` — all authored experiments, fixtures, generated-host specifications, and smoke automation.
- `tasks.md` and `changelog.md` — completion state and checkpoint history.
