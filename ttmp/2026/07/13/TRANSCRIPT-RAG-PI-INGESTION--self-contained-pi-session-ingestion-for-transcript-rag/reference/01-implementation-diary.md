---
Title: Implementation diary
Ticket: TRANSCRIPT-RAG-PI-INGESTION
Status: active
Topics:
    - javascript
    - rag
    - transcripts
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-07-13T16:29:52.986418814-04:00
WhatFor: ""
WhenToUse: ""
---

# Implementation diary

## Goal

Build a self-contained, reproducible Pi-session corpus for the transcript-RAG experiment pipeline.

## Context

The input is three immutable Pi JSONL files. The output is a ticket-local go-minitrace archive and source manifest; no sibling checkout or SQLite schema participates.

## Quick Reference

`bash scripts/01-build-gec-rag-corpus.sh` converts the explicitly selected Pi session directory into `work/corpus/gec-rag/archive` and writes `source-manifest.json`.

## Usage Examples

Pass an alternate source directory and corpus root as the first and second arguments for a controlled test.

## Related

See the ticket design document for the artifact schema and invariants.

## Step 1: Build the selected Pi corpus

The ticket now has a conversion script that treats the selected Pi directory as read-only input. It removes only its own generated archive, invokes go-minitrace once for the complete directory, and emits a manifest containing source hashes and the archive inventory.

### Prompt Context

**User prompt (verbatim):** "Ok, create a new docmgr ticket and Create  a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet point sand pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable.\n\n\nThen work task by task, commit atappropriateintervals, keep a detailed diary as you work"

**Assistant interpretation:** Create and document a self-contained Pi ingestion path, upload the guide, then implement the work in small validated commits.

**Inferred user intent:** Produce a repeatable real-corpus foundation independent of the sibling transcript-RAG implementation.

**Commit (code):** `b4154f0` — `Add self-contained Pi corpus builder`

### What I did

- Created `TRANSCRIPT-RAG-PI-INGESTION`, its design guide, task list, and this diary.
- Uploaded the design PDF to reMarkable under `ai/2026/07/13/TRANSCRIPT-RAG-PI-INGESTION--self-contained-pi-session-ingestion-for-transcript-rag/design-doc/`.
- Implemented and ran `scripts/01-build-gec-rag-corpus.sh`.

### What worked

- One `go-minitrace convert pi` invocation produced three archives from the three selected sessions: 182, 107, and 142 turns respectively.
- The generated source manifest records SHA-256 digests and archive paths.

### What didn't work

- N/A.

### What was tricky to build

Repeated one-file conversions can leave an incomplete go-minitrace manifest. The script converts the whole directory once and refuses to delete outside its own ticket `work/corpus` directory.

### What warrants a second pair of eyes

- Confirm whether the current corpus should include all Pi roles/tool events or restrict source rows before chunking.

### What should be done in the future

- Add archive validation and the v2 source adapter, then wire the corpus into the five representation experiments.

### Code review instructions

- Read `scripts/01-build-gec-rag-corpus.sh`, then inspect the ignored generated manifest.

### Technical details

Raw source is preserved under `~/.pi`; generated corpus data lives only in this ticket’s ignored `work/` tree.
