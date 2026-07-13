---
Title: Pi session ingestion architecture and implementation guide
Ticket: TRANSCRIPT-RAG-PI-INGESTION
Status: active
Topics: [javascript, rag, transcripts]
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: Intern guide for converting immutable Pi JSONL sessions into a validated, self-contained transcript-RAG corpus.
WhatFor: Define reproducible corpus ingestion independent from earlier SQLite and Bleve prototypes.
WhenToUse: Use before running any real-corpus representation experiment.
---

# Pi session ingestion architecture and implementation guide

## Purpose

The v2 transcript-RAG playground needs a real corpus, but it must not depend on another checkout's database schema, mutable index directory, or implementation details. This ticket establishes a self-contained ingestion boundary around the three Pi session files under `~/.pi/agent/sessions/--home-manuel-code-gec-2026-03-16--gec-rag--/`.

The raw JSONL files are evidence. The generated corpus is normalized, versioned input. Bleve indexes, embeddings, summaries, and evaluation reports are derived outputs that can be deleted and recreated.

## System layout

```text
Pi JSONL source files (read-only)
        │
        │ go-minitrace convert pi
        v
ticket work/corpus/active/<session>/*.minitrace.json
        │
        │ validate + write source manifest
        v
corpus-manifest.json ──> v2 units/chunks/representations ──> Bleve experiment indexes
```

The required output tree is:

```text
work/corpus/gec-rag/
  source-manifest.json       # source absolute paths, SHA-256 values, selection rules
  archive/active/...         # go-minitrace output; normalized transcript rows
  validation.json            # counts, session IDs, adapter versions, invariant results
```

`work/` is ignored by Git. The scripts that build and validate it live in this ticket’s `scripts/` directory and are committed.

## Components and responsibilities

- **Pi JSONL:** native agent transcript. Never mutate, rename, or write beside it.
- **go-minitrace converter:** owns Pi event parsing and normalized minitrace schema emission. Use `go-minitrace convert pi --source-dir ... --output-dir ...` rather than a handwritten JSONL parser.
- **Corpus build script:** removes only its own generated output directory, invokes conversion once for the full selected directory, and writes a source manifest. It does not embed or summarize.
- **Validator:** examines generated minitrace files and asserts non-empty sessions, deterministic source inventory, unique source paths, and stable session identifiers.
- **RAG runner:** reads normalized rows and is prohibited from reaching into `~/.pi` directly. This is what keeps experiments portable and repeatable.

## Why not SQLite

The earlier sibling project used SQLite for chunk/vector state. That is useful as a baseline but is not needed for v2 ingestion. Making a SQLite file authoritative would combine source material with one implementation’s indexing choices. It would also make experiments harder to audit because a result could depend on a stale mutable database.

SQLite may later be generated as an inspection cache. If added, it must be derived solely from `archive/` and carry the same source manifest digest. It must not become the path used by the v2 retrieval code.

## Corpus manifest contract

```json
{
  "schema": "transcript-rag-pi-corpus-manifest/v1",
  "sourceDirectory": "/home/manuel/.pi/agent/sessions/--home-manuel-code-gec-2026-03-16--gec-rag--",
  "selection": { "glob": "*.jsonl", "sort": "lexicographic" },
  "sources": [{ "path": "...jsonl", "sha256": "...", "bytes": 123 }],
  "converter": { "command": "go-minitrace convert pi", "version": "recorded at build" },
  "archiveRoot": "archive",
  "createdAt": "RFC3339 UTC timestamp"
}
```

The `sources` array is sorted by absolute path. A changed source hash creates a new corpus identity. The manifest is an experiment input, not a log: include only facts needed to reproduce the conversion.

## Build algorithm

```text
validate source directory exists and contains JSONL files
sort source paths
hash each source and create manifest input
remove only work/corpus/gec-rag/archive
run go-minitrace convert pi once over source directory
discover generated *.minitrace.json files
fail if no archive files were produced
write source-manifest.json atomically
run validator and write validation.json atomically
```

Repeated conversion of one Pi file at a time is prohibited because go-minitrace manifests may then describe only the final conversion. One directory-level conversion produces one coherent archive.

## Validation invariants

- Source directory equals the explicitly requested GEC RAG session directory.
- Every selected source is a `.jsonl` regular file and appears once in sorted manifest order.
- At least one normalized minitrace archive file exists after conversion.
- Every archive file parses as JSON and has a non-empty session identity.
- The validation result records source count, archive count, source digest, and session IDs.
- No source file is written or deleted.

## API references

- `go-minitrace convert pi --source-dir <dir> --output-dir <dir>` — native Pi conversion.
- `go-minitrace help minitrace-schema` — normalized archive field contract.
- `go-minitrace query duckdb --archive-glob ...` — later corpus inspection without introducing a database dependency.
- `rag.sources.minitraceFile(file)` — current playground input adapter; a follow-up adapter will accept an archive directory or merged corpus file.

## Implementation tasks

1. Add committed `scripts/01-build-gec-rag-corpus.sh` and `scripts/02-validate-corpus.js`.
2. Build the corpus once and save only generated outputs under ticket-local ignored `work/`.
3. Add an ingestion self-test against a small copied fixture, not the user’s home directory.
4. Add a v2 source adapter that reads the normalized archive selected by manifest.
5. Feed the corpus into the representation experiment matrix and report the manifest digest with every run.

## Review checklist

- Verify scripts never write under `~/.pi`.
- Verify output deletion is restricted to the ticket’s `work/corpus/gec-rag/archive` directory.
- Verify source hashes and generated archive counts appear in `validation.json`.
- Verify no sibling checkout paths are imported by scripts or runtime code.
- Verify the later RAG command takes the corpus location as an explicit argument.
