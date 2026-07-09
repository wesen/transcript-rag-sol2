---
Title: AgentsView RAG analysis and JavaScript playground design
Ticket: TRANSCRIPT-RAG-PLAYGROUND
Status: complete
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/rag.js
      Note: Concrete implementation of the pipeline, representation, identity, and validation design
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/bleve-rag.js
      Note: Concrete implementation of the Bleve field mapping and four retrieval modes
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/generations.js
      Note: Concrete implementation of the manifest and atomic activation design
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/evaluation.js
      Note: Concrete implementation of the evaluation schemas and metrics
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/playground/verbs/lib/embedder-profiles.js
      Note: Concrete implementation of embedding profile selection, persisted identity, and reopen validation
ExternalSources: []
Summary: Evidence-based architecture and intern-facing implementation guide for an xgoja transcript RAG playground composed from go-minitrace, Geppetto embeddings, and goja-bleve search.
LastUpdated: 2026-07-09T17:53:35.269181839-04:00
WhatFor: Use this document to build and evaluate a JavaScript-first transcript retrieval playground that adopts the useful invariants of AgentsView without prematurely creating a new Go subsystem.
WhenToUse: Read before changing transcript chunking, embedding profiles, vector index persistence, hybrid ranking, citation semantics, or the public JavaScript DSL.
---


# AgentsView RAG analysis and JavaScript playground design

## 0. Reading guide for a new intern

This document designs a playground for retrieval-augmented generation (RAG) over coding-agent transcripts. The word “RAG” is overloaded, so start with four concrete operations:

1. **Normalize** raw Codex, Pi, Claude Code, or other session exports into a common transcript model.
2. **Segment** that transcript into documents and chunks that preserve useful conversation structure.
3. **Index and retrieve** chunks with lexical search, vector similarity, or a hybrid of both.
4. **Cite and use** retrieved chunks by mapping every result back to the session and conversation turns from which it came.

The system is a playground rather than one fixed search product. An experiment should be able to replace the document strategy, chunker, embedder, search engine, fusion policy, or evaluation set without rewriting the other stages.

The key terms used throughout are:

- **Turn:** one normalized transcript entry, such as a user, assistant, or system message.
- **Unit:** the conversation-aware document presented to a chunker. In the AgentsView-inspired strategy, a user turn is one unit and a contiguous stretch of assistant work is another.
- **Chunk:** a bounded window cut from a unit and sent to an embedding model or text index.
- **Anchor:** the exact turn used to place a search hit back into a transcript.
- **Generation:** a complete, queryable set of embeddings produced by one compatible model/chunker/document configuration.
- **Lexical retrieval:** term-oriented search such as BM25/full text.
- **Semantic retrieval:** nearest-neighbor search over embedding vectors.
- **Hybrid retrieval:** fusion of independently meaningful lexical and semantic rankings.

The shortest path through this document is: executive summary, proposed architecture, DSL sketch, implementation phases, and testing strategy. The current-state sections explain why those recommendations exist.

## 1. Executive summary

The recommended first implementation is a **JavaScript orchestration library running in a generated xgoja binary**, not a new custom Go RAG package. Existing local components already cover the hard native boundaries:

- `go-minitrace` provides transcript discovery, conversion, normalized SQLite views, query builders, and lifecycle-bound session handles.
- Geppetto provides profile-resolved embedding providers through `gp.embeddings(settings)` with single and batch embedding calls.
- `goja-bleve` provides persistent or in-memory full-text indexes, vector fields, KNN, and RRF/RSF hybrid search through a fluent JavaScript API.
- xgoja v2 composes those providers, validates the static import graph, builds a purpose-specific runtime, and exposes jsverb, run, eval, or REPL command surfaces.

This composition was tested in the ticket. A vector-enabled xgoja v2 binary was generated with the minitrace, Geppetto, and Bleve providers; JavaScript loaded a minitrace fixture, reduced eight turns to four conversation units, split them into seven overlapping chunks, and executed full-text, KNN, and RRF queries through FAISS-backed Bleve. Both an explicit deterministic offline fixture and the real local Ollama `nomic-embed-text` profile passed persistent build, reopen, search, and evaluation. No custom Go code was required. See `scripts/playground/` and the investigation diary.

The most valuable AgentsView ideas to adopt are not its CLI flags or exact SQLite schema. They are its invariants:

- embed user requests separately but group consecutive assistant work into narrative runs;
- chunk long units with overlap while retaining unit and member offsets;
- keep the normalized transcript store separate from the disposable search index;
- use stable document identities and content hashes so incremental rebuilds are cheap;
- fingerprint every embedding generation with all representation-changing inputs;
- expose only a fully built active generation to readers;
- fuse lexical and vector rankings at a common conversation-unit identity;
- return an anchor and ordinal range so every hit can be inspected in context;
- distinguish permanent document-specific embedding failures from transient provider failures;
- serialize writes and keep read-side search independent.

The first durable playground should therefore have two layers:

1. **JavaScript experiment layer:** strategies, builders, evaluators, query recipes, and result projection. This layer should be easy to edit and run.
2. **Native capability layer:** existing xgoja providers for transcript loading, embeddings, and search. Native objects remain opaque Go-owned handles; experiment results remain plain JSON.

Only add a new Go provider after repeated experiments reveal a stable operation that JavaScript cannot implement safely or efficiently. The ticket proved that single-writer atomic generation activation can also remain in JavaScript. Remaining candidates are concurrent writer locking, a high-throughput streaming build loop, and a reusable offset-aware unit reducer. A public DSL should not be frozen in Go before its vocabulary has been exercised in JavaScript.

### 1.1 Implemented ticket baseline

The ticket now contains a working baseline through retrieval evaluation, not only a proposal. Commits `ff9258d` and `7474f7a` are the evaluation and real-embedding checkpoints described here.

| Area | Implemented and tested | Deliberately deferred |
|---|---|---|
| Pipeline contracts | Fluent source/document/chunker/embedder/index composition, canonical JSON plans, SHA-256 fingerprints, structured diagnostics | A packaged public module and generated TypeScript declarations |
| Transcript representation | Minitrace turn loading, per-turn and AgentsView-style assistant-run units, stable unit/chunk keys, content hashes, rune/byte offsets, anchor citations | Adapter-independent stable turn IDs, tool/thinking policies, streaming corpora |
| Search | Persistent FAISS-backed Bleve mapping; lexical, semantic, native chunk RRF, and explicit unit RRF | Filters, query-string variants, backend portability |
| Generations | Fingerprinted directories, manifests, idempotent rebuild reuse, building/active/retired transitions, atomic `CURRENT`, persisted embedder identity, reopen/profile-drift validation | Multi-writer locks, pruning, rollback command, source deletion reconciliation |
| Evaluation | Versioned graded judgments, precision/recall/hit-rate/MRR/nDCG, four-mode reports, fingerprints, automated assertions | Curated production corpus, experiment matrix, latency and citation-validity metrics |

No custom Go code was added. All authored experiments and smoke scripts remain under this ticket’s `scripts/` directory.

## 2. Problem statement and scope

### 2.1 Goal

Create a JavaScript exploration playground in which an engineer can quickly combine transcript sources, document strategies, chunkers, embedding providers, indexes, fusion policies, filters, and evaluators. The playground should make the AgentsView approach easy to reproduce, vary, measure, and inspect.

The eventual public fluent API should read like the following target. This sketch is intentionally broader than the ticket baseline; the runnable API is documented in Section 8.

```javascript
const pipeline = rag.pipeline("assistant-runs-v1")
  .source(rag.sources.minitraceFile(sessionPath))
  .documents(rag.documents.assistantRuns())
  .chunker(rag.chunkers.runes({ size: 8192, overlap: 0.15 }))
  .embedder(rag.embedders.geppetto({ profile: "ollama-nomic-embedding" }))
  .index(rag.indexes.bleve({ path: indexPath, similarity: "cosine" }))
  .fusion(rag.fusion.rrf({ rankConstant: 60 }))
  .build();

const hits = pipeline.search("why did the index identity change?", {
  mode: "hybrid",
  limit: 10,
});
```

Changing `.documents(...)` or `.chunker(...)` should not require changing transcript ingestion, embedding setup, or result rendering. Every run should produce an inspectable plan and reproducibility metadata.

### 2.2 In scope

- Coding-agent transcript ingestion through the go-minitrace JavaScript API.
- AgentsView’s document, chunk, generation, indexing, and retrieval design.
- xgoja v2 runtime composition and jsverb/REPL exploration surfaces.
- Geppetto profile resolution and embedding APIs.
- Bleve lexical, KNN, and hybrid retrieval.
- Fluent JavaScript builder design informed by researchctl and rag-evaluation-system.
- Reproducible experiments, index manifests, result citations, and evaluation hooks.
- A phased implementation plan that starts without custom Go.

### 2.3 Out of scope for the first implementation

- A web frontend.
- A network service or multi-user authorization model.
- An AgentsView-compatible on-disk schema or CLI.
- A backwards-compatibility layer for any existing experimental DSL.
- Hiding raw transcript or embedding-provider failures behind silent fallbacks.
- Production-scale distributed indexing.
- Automatic LLM answer generation as part of every search. Retrieval must be measurable independently of generation.

## 3. Evidence and repository snapshot

This analysis is based on local source and local CLI documentation captured on 2026-07-09.

| Component | Repository / evidence | Observed revision |
|---|---|---|
| AgentsView | `/home/manuel/code/others/llms/agentsview` | `f02741d15209aba3395c9c085e3ef060e84e95fd` |
| Geppetto | `/home/manuel/code/wesen/go-go-golems/geppetto` | `a3191e4d3d93304a81c8ae9980441f25a62e9539` |
| go-minitrace | `/home/manuel/code/wesen/go-go-golems/go-minitrace` | `7fc9fcf0b0400c3389f8d4a89d5821f66857a3ea` |
| goja-bleve | `/home/manuel/code/wesen/go-go-golems/goja-bleve` | `d3aaa2407b5b4e2c7ed490aa1c71814cc06eebfd` |
| researchctl | `/home/manuel/workspaces/2026-06-30/benchmark-cpu-inference/researchctl` | local workspace evidence |
| rag-evaluation-system | `/home/manuel/workspaces/2026-07-03/improve-rag-evaluation-system/rag-evaluation-system` | local workspace evidence |

The Geppetto worktree already contained an unresolved `ttmp/vocabulary.yaml` conflict and unrelated untracked ticket files before this research. Nothing in that repository was modified. This matters because source inspection is trustworthy, but repository-wide validation was intentionally not attempted there.

The four requested CLI inventories were captured reproducibly by `scripts/capture-cli-help.sh`. Its artifacts include the all-topics index plus relevant individual pages from:

- `xgoja help --all`
- `goja-repl help --all`
- `pinocchio help --all`
- `go-minitrace help --all`

## 4. Current state: how AgentsView implements transcript retrieval

### 4.1 Architectural map

AgentsView separates the authoritative transcript archive from its disposable vector index:

```text
raw agent sessions
       │
       ▼
parser / sync
       │
       ▼
sessions.db                         vectors.db
┌─────────────────────┐             ┌────────────────────────────┐
│ sessions            │ scan units  │ vector_messages mirror     │
│ messages            ├────────────►│ content hashes + offsets   │
│ FTS5 message index  │             │ generations + stamps       │
└──────────┬──────────┘             │ chunks + vec0 KNN tables   │
           │                        └─────────────┬──────────────┘
           │ lexical ranking                      │ vector ranking
           └──────────────────┬───────────────────┘
                              ▼
                    unit-keyed RRF merge
                              │
                              ▼
             session + ordinal range + anchor + snippet
```

`vectors.db` is intentionally separate from `sessions.db`, can be deleted and rebuilt, survives archive resync swaps, and carries enough mirrored content to answer vector queries without joining the archive during KNN search. The rationale is documented in `docs/semantic-search-internals.md:11-27`.

The concrete mirror schema is in `internal/vector/index.go:29-47`: one `vector_messages` row per unit plus `vector_meta`. `IndexSpec` binds table names, generation prefixes, and schema version so multiple stores can share the vector database without resetting each other (`internal/vector/index.go:53-113`).

### 4.2 Document model: user documents and assistant runs

AgentsView does not embed every message independently. `ScanEmbeddableUnits` streams non-system user/assistant rows and reduces them as follows (`internal/db/messages.go:366-464`):

- Each eligible user message becomes a single user unit.
- Consecutive eligible assistant messages become one run unit.
- A run closes at a user message, session boundary, or sidechain-state transition.
- Excluded rows are invisible to the reducer rather than introducing a second “does this split?” rule.
- Assistant member text is joined with one blank line and no synthetic role labels.

The reducer implementation is small and deterministic (`internal/db/messages.go:523-626`). This is a quality and cost decision. AgentsView’s corpus observation was that roughly 1.1 million assistant messages collapsed into about 44,000 assistant runs, approximately 25 times fewer assistant-side documents. Short procedural messages become useful when retrieved with the surrounding work narrative (`docs/semantic-search-internals.md:62-68`).

Pseudocode:

```text
run = []

for row in rows ordered by (session, ordinal):
    if row is excluded:
        continue

    if session changed or sidechain state changed:
        emit run if non-empty

    if row.role == user:
        emit run if non-empty
        emit single-user unit
    else if row.role == assistant:
        append row to run

emit run if non-empty
```

AgentsView also classifies a unit as subordinate when it belongs to a subagent/fork session, belongs to a parent-linked non-continuation session, or is a sidechain unit (`internal/db/messages.go:496-508`). Subordinate content remains searchable and is downranked rather than deleted.

### 4.3 Stable document identities and revision hashes

The mirror uses a stable `doc_key` based on the first member of the unit. UUID-based keys survive ordinal renumbering; legacy ordinal-based keys may re-embed after a resync. A run keeps its identity as its active tail grows, while its content hash changes and causes the run to re-embed. The scheme and collision escaping are explained in `docs/semantic-search-internals.md:105-134` and implemented in `internal/vector/mirror.go:102-140`.

This distinction is fundamental:

- **Identity answers:** “Is this logically the same document slot?”
- **Revision answers:** “Does its current content need a new embedding?”

The playground should preserve that separation. A chunk ID derived only from array position is insufficient for incremental indexing.

Recommended playground identity:

```text
unit_key  = <strategy-version>:<session-id>:<first-stable-turn-id-or-ordinal>
revision  = sha256(canonical-unit-content + representation-metadata)
chunk_key = <unit_key>:<revision-prefix>:<chunk-index>
```

The strategy version belongs in identity or generation metadata so changing the meaning of a unit cannot silently reuse old vectors.

### 4.4 Chunking and anchoring

AgentsView chunks unit content by rune count, not byte count, with a default maximum of 8192 runes and 15 percent overlap (`internal/vector/index.go:159-166`, `docs/semantic-search-internals.md:207-223`). The overlap is derived by one function used by both the splitter and generation fingerprint, preventing behavior/metadata drift.

Run units also store member offsets. When a chunk matches, its center rune selects the anchor member. The returned snippet is clipped to that member’s span rather than leaking unrelated text from the rest of the run (`internal/vector/search.go:229-294`).

Pseudocode:

```text
chunks = split(unit.content, maxRunes, overlap)

for each matched chunk:
    center = chunk.start + actualChunkLength / 2
    member = last unit.member where member.runeStart <= center
    snippet = intersection(chunk.window, member.window)
    return unit range + member ordinal + snippet
```

The playground prototype currently retains unit ranges but does not yet persist per-member byte/rune offsets or compute a member-level anchor. That is a deliberate Phase 1 gap, not a feature to omit.

### 4.5 Generations and fingerprints

AgentsView treats vectors as generations moving through `building → active → retired`. A fingerprint includes model, dimension, maximum input size, overlap, input suffix, and document-unit scheme (`docs/semantic-search-internals.md:175-205`). Query-time search uses only the active generation and fails if it is stale or incomplete.

The correct lesson is that an embedding model name alone is not enough. Any input that changes vector meaning or document boundaries must invalidate the generation:

```text
fingerprint = sha256(canonicalJSON({
    schemaVersion,
    sourceNormalizerVersion,
    documentStrategy,
    documentStrategyOptions,
    chunker,
    chunkerOptions,
    embeddingProvider,
    embeddingModel,
    dimensions,
    inputPrefix,
    inputSuffix,
    distanceMetric,
}))
```

Lexical analyzer configuration should have its own fingerprint or be included in a unified index manifest.

### 4.6 Refresh and build pipeline

The AgentsView build has two conceptual stages:

1. **Mirror refresh:** scan authoritative transcript units; insert new identities; update changed revisions and metadata; remove missing units and their vectors.
2. **Fill:** select documents not stamped for the target generation, chunk and embed them in parallel, serialize index writes, and activate only after full coverage.

The ordering of vector deletion before mirror-row deletion prevents dead vectors from occupying KNN slots (`docs/semantic-search-internals.md:232-248`). Fill parallelizes embedding requests but preserves a single writer (`docs/semantic-search-internals.md:250-271`).

It distinguishes document-specific permanent errors, such as content length or policy rejection, from transient or configuration errors. Permanent document errors are stamped as skipped for that revision; network, rate-limit, server, authentication, route, and model failures abort the build so the corpus cannot be silently marked complete.

Recommended playground build pseudocode:

```text
plan = compilePipeline(config)
target = openBuildingGeneration(plan.fingerprint)

for unit in source.scan():
    mirror.upsert(identity=unit.key, revision=hash(unit), metadata=unit.metadata)

mirror.removeMissingIdentitiesAfterDeletingTheirIndexDocuments()

for page in mirror.pending(target):
    chunks = parallelMap(page, plan.chunker)
    vectors = embedBatch(chunks)
    singleWriter.save(chunks, vectors, target)
    stampSuccessfulRevisions(page, target)

if target.coverageIsComplete():
    atomicallyActivate(target)
```

### 4.7 Concurrency and lifecycle

AgentsView uses a dedicated vector write lock and a single in-process manager. Embedding after sync is debounced; a running build is not duplicated; a backstop reconciliation catches missed work (`docs/semantic-search-internals.md:281-303`). Search opens the vector database read-only.

For the playground, the initial rule should be simpler:

- one CLI process owns a persistent index path during build;
- experiments use distinct index directories derived from their fingerprint;
- a completed manifest file marks an index queryable;
- search never opens a directory lacking that completion marker;
- JavaScript always closes minitrace sessions, Bleve indexes, and profile registries in `finally` blocks.

Only add a daemon and lock manager after the CLI workflow is reliable.

### 4.8 Semantic and hybrid search

AgentsView semantic search over-fetches `max(limit × 4, 200)` vector hits, applies metadata and scope filters, and truncates afterward (`internal/db/search_content.go:716-857`). This makes filters simple but can under-fill narrow searches.

Hybrid search runs an FTS leg and a vector leg, maps both to a common unit key, and merges ranks with reciprocal rank fusion. Its local RRF implementation uses rank constant 60 and shifts subordinate units by five ranks (`internal/db/search_content.go:889-959`):

```text
score(unit) = Σ over legs [1 / (60 + effectiveRank(unit, leg))]
effectiveRank = rank + 5 if subordinate else rank
```

FTS hits are message-level, so AgentsView resolves each message to its containing embedding unit before fusion. If an FTS message has no containing unit, it survives with a message-level key (`internal/db/search_content.go:860-1019`). This avoids losing exact-term matches merely because the vector mirror is stale or excludes that row.

`goja-bleve` can run query and KNN clauses in one request and ask Bleve to apply RRF. The ticket prototype does this at chunk identity and collapses returned hits by unit afterward. That proves composition, but it is not fully equivalent to AgentsView’s unit-level fusion. The durable DSL must explicitly choose one of these semantics:

- index one vector per unit and let Bleve fuse by unit;
- index chunks, retrieve a wider window, collapse each leg to unit ranks in JavaScript, then run explicit RRF;
- accept chunk-level fusion as a different experiment and label it accurately.

The recommended AgentsView-compatible mode is the second option because long units require multiple vectors yet citations and deduplication should remain unit-based.

### 4.9 Result citations and context

Every AgentsView result carries:

- session ID;
- anchor ordinal;
- unit ordinal range `[start, end]`;
- subordinate and lineage metadata;
- a message-local snippet;
- a score for semantic/hybrid modes.

The range remains structurally meaningful even for lexical results. Search can then hand the cursor to a message-window API (`docs/semantic-search.md:297-410`). The playground should use the same core result shape:

```typescript
interface RetrievalHit {
  unitKey: string;
  chunkKey?: string;
  sessionId: string;
  ordinalRange: [number, number];
  anchorOrdinal: number;
  snippet: string;
  score: number;
  ranks?: { lexical?: number; semantic?: number; fused?: number };
  provenance: {
    sourcePath?: string;
    documentStrategy: string;
    chunker: string;
    generation: string;
  };
}
```

## 5. Capability inventory: what already exists

### 5.1 xgoja v2: composition and runtime boundary

xgoja v2 describes providers, selected runtime modules, source sets, commands, and artifacts in one declarative plan (`go-go-goja/cmd/xgoja/doc/17-xgoja-v2-reference.md:28-100`). Providers are ordinary Go imports selected at build time; runtime modules become explicit `require(...)` aliases (`17-xgoja-v2-reference.md:166-216`).

Relevant properties:

- `xgoja doctor` validates schema, local module resolution, and source plans before build.
- JavaScript sources have a statically validated import graph; bare imports must match selected runtime modules (`17-xgoja-v2-reference.md:276-295`).
- `go.tags`, `go.ldflags`, and `go.env` express the Bleve/FAISS vector build without a handwritten main package (`17-xgoja-v2-reference.md:119-138`).
- Builtin `eval`, `run`, `repl`, and `jsverbs` command types can coexist (`17-xgoja-v2-reference.md:319-360`).
- Generated binaries include only the capabilities explicitly selected by the spec.

This is the right host boundary for the playground. The checked-in spec is the reproducible declaration of native powers available to an experiment.

### 5.2 go-minitrace JavaScript API

The `minitrace` module exports `importer`, `db`, `sources`, `importPolicy`, `cache`, `limits`, `query`, `view`, and `session` builders plus SQL literal helpers (`go-minitrace/pkg/minitracejs/module.go:13-70`).

| API | Role in the playground |
|---|---|
| `mt.importer()` | Detect, convert, preview, diagnose, and save raw transcript formats. |
| `mt.sources()` | Compose file, directory, glob, content, or runtime archive sources. |
| `mt.importPolicy()` | Decide strictness and auto-conversion behavior. |
| `mt.cache()` | Choose memory, disk, or automatic normalized-query caching. |
| `mt.limits()` | Bound rows, columns, and cell sizes. |
| `mt.db()` | Build a normalized read-only SQLite query handle over one or more sources. |
| `mt.session()` | Open a high-level lifecycle-bound transcript handle. |
| `mt.query()` | Build named query recipes such as turn rows or transcript rows. |
| `mt.view()` / `session.view()` | Execute common projections and return plain JSON rows. |

The turn recipe selects ordered `session_id`, `turn_index`, role, content, thinking, token, and raw fields (`go-minitrace/pkg/minitracejs/query_view_session.go:61-82`). This is sufficient to implement document strategies in JavaScript without changing minitrace.

Lifecycle rule:

```javascript
const session = mt.session().File(path).Open();
try {
  const turns = session.query("SELECT ... FROM turns ORDER BY turn_index");
  // experiment
} finally {
  session.close();
}
```

The normalized DB is intentionally a transcript query surface, not the vector index. Its JavaScript query path is read-only and bounded. Do not force vector persistence into the minitrace session handle.

### 5.3 Geppetto JavaScript embeddings API

The current Geppetto source exports `embeddings` beside `inferenceProfiles`, `engine`, `agent`, stores, tools, and schema (`geppetto/pkg/js/modules/geppetto/module.go:175-191`).

Exact embedding surface:

```javascript
const gp = require("geppetto");
const settings = gp.inferenceProfiles.load(profilePath).resolve(profileSlug);
const embedder = gp.embeddings(settings);

const model = embedder.model();       // { name, dimensions }
const vector = embedder.embed(text);  // number[]
const vectors = embedder.embedBatch(texts);
```

`gp.embeddings(settings)` rejects plain JavaScript settings and requires a registry-resolved, Go-owned `InferenceSettings` wrapper. It builds a provider through `NewSettingsFactoryFromInferenceSettings`; calls inherit the runtime lifetime context (`geppetto/pkg/js/modules/geppetto/api_embeddings.go:11-68`). The TypeScript declaration defines `EmbeddingModel`, `EmbeddingsProvider`, and `embeddings(settings)` at `spec/geppetto.d.ts.tmpl:122-133`.

Important documentation drift: the installed `pinocchio help geppetto-js-api-reference` page captured by this ticket does not mention `gp.embeddings`, while the checked-out source, tests, and TypeScript declaration do. The build experiment proved the API is present when xgoja compiles against the local Geppetto checkout. Therefore:

- pin local module revisions during playground development;
- generate and smoke-test the runtime actually used;
- do not infer capability solely from an installed Pinocchio help page;
- update the upstream help page separately rather than adding a compatibility alias.

### 5.4 goja-repl database module

`require("database")` can configure a `database/sql` driver, execute DDL/DML, query rows, and close the connection. It is useful for experiment metadata or a simple manifest database.

It does not by itself solve vector search:

- the generated host must link the required SQL driver;
- loading SQLite vector extensions is not part of the documented API;
- there is no generation, chunk, or KNN abstraction;
- letting arbitrary scripts configure production databases is a host-policy concern.

Use it only when a small relational experiment needs writable tables. Do not choose it over Bleve merely because it can create SQLite tables.

### 5.5 goja-bleve

`goja-bleve` already exposes the missing search-engine primitives through `require("bleve")`:

- text, keyword, numeric, date, boolean, geo, IP, and vector field mappings;
- memory, create, and open index builders;
- individual and batch indexing;
- match, term, phrase, boolean, and query-string queries;
- KNN clauses with cosine, dot product, or L2 vector similarity;
- RRF and RSF hybrid score modes;
- stored fields, highlighting, sorting, pagination, and explanations;
- provider registration and TypeScript declarations.

The concise vector/hybrid contract is documented in `goja-bleve/README.md:45-94`. The module uses hidden Go references and explicit `.build()` terminals (`README.md:3-26`). Persistent index paths and lifecycle remain explicit host/script responsibilities (`README.md:96-129`).

Vector support requires the `vectors` build tag plus FAISS/CGO linking. The ticket’s `xgoja-vectors.yaml` expresses both and built successfully on this machine.

### 5.6 Fluent API precedents

#### researchctl

researchctl’s project builder mutates typed Go specs, returns the same builder for chaining, accepts optional nested configurator callbacks, and separates `toSpec()` from `validate()` (`researchctl/pkg/gojamodules/researchctl/builders.go:9-116`). The public module includes TypeScript builder declarations and interface assertions (`module.go:13-47`).

Useful patterns:

- one obvious root factory;
- defaults established at entity creation;
- callbacks configure nested builders without serializing functions;
- validation is explicit and structured;
- terminal output is a typed spec, not the mutable builder object.

Weakness to avoid: many nested entity builder types are typed as `any` in the current declaration, reducing editor feedback.

#### rag-evaluation-system DSL design

The local DSL overhaul guide recommends typed intent specs before serialized IR, hidden typed references for high-level handles, eager method-boundary validation, `.validate()` plus `.toIR()` terminals, and a hybrid API where fluent builders describe complex specs while concise helpers handle simple tree structure. See its sections at `design-doc/05-rag-evaluation-system-dsl-overhaul-design-and-implementation-guide.md:69-125`, `429-504`, and `681-803`.

For this playground, “IR” is the compiled pipeline plan and generation manifest. JavaScript callbacks may configure a builder during compilation, but an index manifest must contain only serializable data.

## 6. Gap analysis

The existing components cover ingestion, embedding, and search, but they do not yet form one transcript-RAG product contract.

| Required capability | Existing support | Gap |
|---|---|---|
| Raw transcript conversion | go-minitrace importer | None for supported adapters. |
| Normalized turn access | minitrace DB/session/query/view | Need a blessed RAG-oriented turn projection. |
| AgentsView unit reducer | Implemented in ticket JavaScript | Stable unit keys, content hashes, member rune/byte offsets, per-turn alternative, and deterministic tests exist. Sidechain/lineage policy and tests over more adapters remain. |
| Rune chunking | Implemented in ticket JavaScript | Stable chunk keys, rune/byte ranges, overlap, anchor selection, and fingerprints exist. Natural-boundary and tokenizer-aware variants remain. |
| Embeddings | Geppetto JS API | Help drift; synchronous calls; experiment needs concurrency/batch policy and provider error taxonomy. |
| Lexical index | Implemented goja-bleve adapter | Stored transcript field mapping and manifest conventions exist; exact-term/query-string variants remain. |
| Vector KNN | goja-bleve + FAISS | Build portability and non-FAISS alternative require decisions. |
| Hybrid fusion | Implemented in Bleve adapter | Native chunk RRF and explicit pre-fusion unit collapse are separate named modes with component evidence. Filters and larger golden corpora remain. |
| Incremental generations | Generation lifecycle implemented | Deterministic IDs, manifests, validation, reuse, activation, and retirement exist. Source deletion reconciliation, locks, rollback, and cleanup remain. |
| Citations | Implemented through chunk results | Member offsets, anchor selection, ordinal ranges, and stored citation fields exist. Context fetch and snippet policy remain. |
| Evaluation | Implemented baseline | Versioned judgments, five metrics, reports, and assertions exist. Curated datasets, matrices, latency, and citation validity remain. |
| Reproducibility | Implemented baseline | xgoja specs, captured revisions, canonical plan/corpus/dataset fingerprints, manifests, and smoke scripts exist. Environment capture can be expanded. |

## 7. Proposed architecture

### 7.1 Layers and ownership

```text
┌──────────────────────────────────────────────────────────────────┐
│ jsverb / run / REPL experiment                                   │
│ chooses a pipeline, corpus, query set, and output format          │
└──────────────────────────────┬───────────────────────────────────┘
                               │
┌──────────────────────────────▼───────────────────────────────────┐
│ JavaScript rag DSL                                               │
│ source → documents → chunks → embeddings → index → fusion        │
│ compiles serializable plan + validates cross-stage contracts      │
└──────────────┬──────────────────┬───────────────────┬────────────┘
               │                  │                   │
       ┌───────▼────────┐ ┌──────▼──────────┐ ┌─────▼───────────┐
       │ minitrace      │ │ geppetto        │ │ goja-bleve      │
       │ opaque session │ │ opaque embedder │ │ opaque index    │
       │ plain rows out │ │ vectors out     │ │ plain hits out  │
       └───────┬────────┘ └──────┬──────────┘ └─────┬───────────┘
               └─────────────────┼──────────────────┘
                                 ▼
                    manifest + metrics + citations
```

The JavaScript DSL owns experiment semantics. Native providers own resources, external I/O, and performance-sensitive engines. A builder may hold JavaScript strategy functions during compilation, but the compiled plan must be plain JSON except for opaque runtime handles that never enter a manifest.

### 7.2 Package layout

The implemented ticket layout is:

```text
scripts/playground/
  xgoja.yaml
  xgoja-vectors.yaml
  profiles.yaml
  fixtures/
    sample.minitrace.json
    evaluation.json
  verbs/
    playground.js
    vector.js
    generations.js
    evaluation.js
    selftest.js
    vector_selftest.js
    evaluation_selftest.js
    lib/
      rag.js
      bleve-rag.js
      generations.js
      evaluation.js
scripts/run-playground-smoke.sh
scripts/run-vector-playground-smoke.sh
scripts/run-generation-lifecycle-smoke.sh
scripts/run-evaluation-smoke.sh
```

After the API has been exercised on a larger corpus, move the stable subset to a dedicated repository or provider-shipped source set. A possible decomposed library remains:

```text

future lib/rag/
  pipeline.js          # root builder and compiler
  contracts.js         # validation and diagnostics
  identity.js          # unit/chunk keys and fingerprints
  sources/
    minitrace.js
  documents/
    assistant-runs.js
    per-turn.js
    sliding-turns.js
  chunkers/
    runes.js
    paragraphs.js
    tokens.js
  embedders/
    geppetto.js
    deterministic-test.js
  indexes/
    bleve.js
    memory.js
  fusion/
    rrf.js
  citations/
    anchors.js
  evaluation/
    metrics.js
    runner.js
```

Do not introduce a second top-level Go module. xgoja generated build workspaces are temporary artifacts; the source project continues to use its existing top-level module conventions.

### 7.3 Pipeline contract

The following interface remains the target public contract. The ticket currently implements `source`, `documents`, `chunker`, `embedder`, `index`, `validate`, `plan`, `inspect`, and `build`. Fusion, filters, refresh, evaluation, and `close` live in separate adapters or commands until their vocabulary stabilizes.

```typescript
interface PipelineBuilder {
  source(source: TranscriptSource): this;
  documents(strategy: DocumentStrategy): this;
  chunker(chunker: Chunker): this;
  embedder(embedder: Embedder): this;
  index(index: SearchIndex): this;
  fusion(policy: FusionPolicy): this;
  filter(policy: FilterPolicy): this;
  evaluate(evaluator: Evaluator): this;
  validate(): Diagnostic[];
  plan(): PipelinePlan;
  build(): Pipeline;
}

interface Pipeline {
  inspect(): PipelinePlan;
  refresh(options?: RefreshOptions): BuildReport;
  search(query: string, options?: SearchOptions): RetrievalHit[];
  close(): void;
}
```

The exact ticket builder is:

```javascript
rag.pipeline()
  .source(rag.sources.minitraceFile(file))
  .documents(rag.documents.agentsViewRuns())
  .chunker(rag.chunkers.runes({ size: 120, overlap: 18 }))
  .embedder(rag.embedders.hash({ dimensions: 64 }))
  .index(rag.indexes.memory());
```

Available alternatives are `rag.documents.turns()` and `rag.chunkers.whole()`. The deterministic hash embedder is for contract tests only; `rag.embedders.geppetto(settings)` wraps the real Geppetto API.

In the future public API, builder methods should return `this`. Complex nested options may accept configurator callbacks, but every capability should also have an explicit factory so strategies remain reusable. The following is a target sketch, not a checked-in factory:

```javascript
const runs = rag.documents.assistantRuns()
  .includeRoles("user", "assistant")
  .systemRows("ignore")
  .sidechains("separate")
  .version("assistant-runs-v1");
```

### 7.4 Stage interfaces

These are conceptual streaming interfaces for the eventual packaged API. The ticket’s materialized equivalents use `load()` for sources and `apply()` for document/chunk strategies.

```typescript
interface TranscriptSource {
  describe(): SerializableSourceSpec;
  scan(): Iterable<TranscriptTurn>;
}

interface DocumentStrategy {
  describe(): SerializableStrategySpec;
  reduce(turns: Iterable<TranscriptTurn>): Iterable<UnitDocument>;
}

interface Chunker {
  describe(): SerializableChunkerSpec;
  split(unit: UnitDocument): Chunk[];
}

interface Embedder {
  model(): { name: string; dimensions: number; provider: string; profile: string };
  embed(text: string): number[];
  embedBatch(texts: string[]): number[][];
}

interface SearchIndex {
  describe(): SerializableIndexSpec;
  openBuild(generation: GenerationSpec): IndexWriter;
  openSearch(generation: GenerationSpec): IndexReader;
}
```

The initial JavaScript implementation may return arrays rather than true iterators because Goja/native boundaries already materialize query rows. Preserve the conceptual streaming contracts so a later Go provider can optimize without changing the public vocabulary.

### 7.5 Unit and chunk representation

```typescript
interface UnitMember {
  ordinal: number;
  role: "user" | "assistant";
  runeStart: number;
  runeEnd: number;
  byteStart: number;
  byteEnd: number;
  contentHash: string;
}

interface UnitDocument {
  key: string;
  sessionId: string;
  kind: "user" | "assistant-run" | string;
  ordinalStart: number;
  ordinalEnd: number;
  members: UnitMember[];
  content: string;
  runeLength: number;
  byteLength: number;
  contentHash: string;
}

interface Chunk {
  key: string;
  unitKey: string;
  sessionId: string;
  kind: string;
  chunkIndex: number;
  chunker: string;
  runeStart: number;
  runeEnd: number;
  byteStart: number;
  byteEnd: number;
  ordinalStart: number;
  ordinalEnd: number;
  memberOrdinals: number[];
  anchorOrdinal: number;
  content: string;
  contentHash: string;
  citation: {
    sessionId: string;
    ordinalStart: number;
    ordinalEnd: number;
    anchorOrdinal: number;
  };
}
```

The Bleve document stores text, `unitKey`, session ID, kind, ordinal bounds, anchor ordinal, content hash, and embedding; the Bleve document ID is the chunk key. The current identities include ordinal ranges, so they are deterministic for a fixed normalized transcript but do not survive insertion-induced ordinal shifts. A future cross-adapter stable turn ID should replace or supplement that fallback.

### 7.6 Index manifest

Each persistent generation directory contains a manifest from creation onward. Its status and transition history make interrupted builds visible; only a validated `active` generation may be named by `CURRENT`. The implemented shape is:

```json
{
  "schema": "transcript-rag-generation/v1",
  "generationId": "g-ba56c8e79a23cf54-5f7f0e631d9bd4de",
  "status": "active",
  "createdAt": "2026-07-09T20:00:00Z",
  "updatedAt": "2026-07-09T20:00:05Z",
  "plan": { "schema": "transcript-rag-build-plan/v1", "fingerprint": "sha256:..." },
  "planFingerprint": "sha256:...",
  "corpusFingerprint": "sha256:...",
  "index": { "engine": "bleve-scorch-faiss", "path": "index.bleve" },
  "counts": { "rows": 8, "units": 4, "chunks": 7, "indexedChunks": 7 },
  "validation": { "expectedChunks": 7, "indexedChunks": 7, "valid": true },
  "transitions": [
    { "status": "building", "at": "...", "reason": "generation created" },
    { "status": "active", "at": "...", "reason": "validated index activated" }
  ]
}
```

The directory name combines truncated plan and corpus digests. Build or idempotently resume that immutable directory, verify the document count, mark the manifest active, atomically replace `CURRENT`, then retire the previously active manifest. Search rejects a missing pointer or a pointer to any non-active generation. The current implementation assumes one writer.

### 7.7 Search flow

The adapter exposes four exact mode names:

- `lexical`: Bleve match query, followed by first-hit-per-unit collapse.
- `semantic`: FAISS KNN query, followed by first-hit-per-unit collapse.
- `native-rrf`: Bleve fuses chunk rankings, then JavaScript collapses results to units.
- `unit-rrf`: JavaScript collapses lexical and semantic legs independently, then applies RRF by unit key.

```text
query text
   ├─► lexical query ─► ranked chunk hits ─► collapse to unit ranks ─┐
   │                                                               │
   └─► embed query ─► KNN chunk hits ─► collapse to unit ranks ─────┤
                                                                   ▼
                                                           RRF by unit key
                                                                   │
                                                       metadata/scope filters
                                                                   │
                                                       anchor + local snippet
                                                                   ▼
                                                          RetrievalHit[]
```

For evaluation, preserve component ranks and raw scores even if the user-facing result only shows a fused score.

### 7.8 Validation model

Use three validation layers:

1. **Eager method validation:** invalid dimensions, negative overlap, unknown mode, or wrong opaque wrapper throws immediately.
2. **Plan validation:** `.validate()` returns structured cross-stage issues, such as chunk overlap ≥ size or embedder dimensions not matching an existing index.
3. **Runtime validation:** provider/network/index errors include stage, item identity, retryability, and remediation.

```typescript
interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
  remediation?: string;
}
```

Ordinary incomplete plans should produce diagnostics. Unsafe runtime conditions should throw.

## 8. Runnable API and command examples

These examples match the checked-in implementation. Run them through the generated hosts or the smoke scripts rather than a generic Node.js process; `minitrace`, `geppetto`, `bleve`, and jsverb sentinels are xgoja-provided capabilities.

### 8.1 Inspect document boundaries without embeddings

```javascript
const rag = require("./lib/rag");

const snapshot = rag.pipeline()
  .source(rag.sources.minitraceFile(file))
  .documents(rag.documents.agentsViewRuns())
  .chunker(rag.chunkers.runes({ size: 2500, overlap: 375 }))
  .inspect();

return snapshot.units.map(unit => ({
  key: unit.key,
  ordinalStart: unit.ordinalStart,
  ordinalEnd: unit.ordinalEnd,
  members: unit.members.length,
  runes: unit.runeLength,
  bytes: unit.byteLength,
}));
```

The equivalent checked-in command is `playground rag inspect <file> --chunk-size 2500 --chunk-overlap 375`.

### 8.2 Compare implemented document strategies

```javascript
const strategies = [
  rag.documents.agentsViewRuns(),
  rag.documents.turns(),
];

const snapshots = strategies.map(strategy => rag.pipeline()
  .source(rag.sources.minitraceFile(file))
  .documents(strategy)
  .chunker(rag.chunkers.whole())
  .inspect());
```

To add a new strategy, implement `name`, `describe()`, and `apply(rows)`. The contract self-test injects an alternative strategy object directly, proving the builder is not coupled to the two factories.

### 8.3 Build and activate a persistent generation

```bash
scripts/playground/dist/transcript-rag-playground-vectors \
  playground generations build \
  scripts/playground/fixtures/sample.minitrace.json \
  scripts/playground/work/my-generation \
  --chunk-size 120 \
  --chunk-overlap 18 \
  --embed-profile ollama-nomic-embedding \
  --output json
```

The command resolves the named Geppetto profile, compiles a `transcript-rag-build-plan/v1`, derives a generation ID from its plan and corpus fingerprints, creates or resumes the Scorch/FAISS index, validates the indexed count, and atomically updates `CURRENT`. `ollama-nomic-embedding` is the default and resolves to local Ollama `nomic-embed-text` with 768 dimensions. The plan persists provider, profile slug, model name, and dimensions.

Search and evaluation reconstruct the embedder from that persisted identity. They compare every identity field with the currently resolved profile and stop on drift; they do not accept an override that could query stored vectors with a different model. Offline suites pass `--embed-profile deterministic-hash-smoke-only` explicitly, keeping network/model availability out of contract tests without changing the application default.

### 8.4 Search the active generation

```bash
scripts/playground/dist/transcript-rag-playground-vectors \
  playground generations search \
  scripts/playground/work/my-generation \
  "why did the retrieval identity change?" \
  --mode unit-rrf \
  --limit 5 \
  --overfetch 200 \
  --rank-constant 60 \
  --output json
```

Each hit includes `unitKey`, representative `chunkKey`, citation bounds, fused score, and component ranks/scores. A context-fetch helper is still deferred; use the returned session ID and anchor ordinal in a minitrace query when inspecting source turns.

### 8.5 Evaluate retrieval independently of generation

The judgment schema is `transcript-rag-evaluation/v1`:

```json
{
  "schema": "transcript-rag-evaluation/v1",
  "name": "example-v1",
  "queries": [
    {
      "id": "hybrid-rank-fusion",
      "query": "combine exact and semantic ranks",
      "relevance": {
        "unit:v1/assistant-run/session/7-7": 3,
        "unit:v1/user/session/6-6": 1
      }
    }
  ]
}
```

Run all retrieval modes against the same active generation:

```bash
scripts/playground/dist/transcript-rag-playground-vectors \
  playground rag-eval run \
  scripts/playground/fixtures/evaluation.json \
  scripts/playground/work/my-generation \
  --modes lexical,semantic,native-rrf,unit-rrf \
  --limit 3 \
  --report-file scripts/playground/work/report.json \
  --output json
```

`--report-file` writes the reusable `transcript-rag-evaluation-report/v1` artifact. `--output` is the separate Glazed formatter control. Do not add an application field named `outputFile`: it becomes `--output-file` and collides with the framework’s built-in flag.

## 9. What should stay in JavaScript and what may need Go

### 9.1 Keep in JavaScript initially

- Pipeline vocabulary and builders.
- Alternative document and chunk strategies.
- Experiment matrices and evaluation metrics.
- RRF variants, post-filters, and result projections.
- Manifest schemas and plan inspection.
- Query sets and relevance judgments.
- Small-corpus in-memory search for deterministic tests.

These areas change frequently and benefit from rapid iteration.

### 9.2 Consider a Go provider only after the contract stabilizes

- Streaming millions of turns without materializing all rows in Goja.
- Stable unit reduction with precise rune/byte member offsets across many adapters.
- Concurrent batch embedding with bounded queues and cancellation.
- Multi-writer generation locks, stronger crash recovery, and high-volume reconciliation.
- Durable revision stamps and deletion reconciliation.
- A backend-neutral unit-level fusion engine if Bleve chunk-level fusion is insufficient.

If created, the provider should expose the same stage vocabulary through opaque builders and generate TypeScript declarations. It should not add a compatibility facade for early ticket scripts.

## 10. Implementation plan

### Phase 0: preserve the ticket playground as executable evidence

Status: complete.

- Keep `scripts/capture-cli-help.sh` reproducible.
- Keep both xgoja specs and the offline fixture.
- Keep the deterministic hash embedder clearly labeled test-only.
- Run `scripts/run-playground-smoke.sh` for the non-vector composition.
- Run `scripts/run-vector-playground-smoke.sh` for the FAISS-backed hybrid composition.

Completed acceptance:

- xgoja doctor passes both specs.
- the non-vector smoke reports four units and seven chunks;
- Geppetto reports the configured model without sending a request;
- the vector smoke reports `vectorSupport: true`, seven indexed chunks, and three unit-collapsed hits.

### Phase 1: extract a tested JavaScript RAG library

Status: baseline complete in the ticket; packaging and advanced strategies deferred.

The ticket now provides a reusable `verbs/lib/rag.js` module.

Implement:

- serializable `describe()` on every strategy;
- structured diagnostics;
- stable unit/chunk identity helpers;
- member byte/rune offsets;
- AgentsView-compatible anchor selection;
- per-turn and assistant-run strategies;
- rune-window and whole-unit chunkers;
- deterministic unit tests over ticket fixtures.

Sliding-turn, paragraph-aware, and token-aware strategies remain future additions.

Completed acceptance:

- every plan is JSON-serializable;
- invalid cross-stage settings fail before indexing;
- Unicode chunk/anchor tests pass;
- system rows do not accidentally split assistant runs;
- strategy changes alter fingerprints.

### Phase 2: durable Bleve adapter and manifests

Status: persistent vector adapter and manifest core complete; text-only durability and reconciliation deferred.

Implement:

- a standard stored-field mapping for transcript chunks;
- batch writes;
- build directories and completion manifests;
- fingerprint-derived index paths;
- explicit open/close lifecycle;
- reopen support and deterministic generation reuse;
- explicit vector-build diagnostics.

Cleanup commands and a durable text-only backend remain future work.

Completed acceptance:

- interrupted builds are never opened for search;
- reopening an active index returns identical results;
- dimension mismatch is detected before query.

Remaining acceptance: deleted source units are absent after reconciliation.

### Phase 3: AgentsView-compatible hybrid and citations

Status: retrieval and citation core complete; context fetching and lineage classification deferred.

Implement two named modes rather than conflating semantics:

- `native-rrf`: chunk-level RRF inside Bleve, then unit collapse.
- `unit-rrf`: independent lexical/KNN windows, collapse to unit rank, explicit RRF in JavaScript.

Add:

- anchor selection from member offsets;
- stored citation ranges and representative chunk evidence.

Message-local snippet policy, context-window fetching, and subordinate classification remain future work.

Completed acceptance:

- repeated chunks from one unit do not dominate `unit-rrf`;
- lexical-only hits survive when no vector chunk exists;
- every result resolves to an existing session/turn;
- component ranks explain the fused order.

### Phase 4: generation lifecycle and incremental refresh

Status: immutable generation activation core complete; source-incremental reconciliation deferred.

Implement:

- building/active/retired states;
- deterministic plan/corpus-derived generation IDs;
- active-generation reuse and idempotent chunk upsert on resume;
- validated count and full embedding-identity checks;
- atomic `CURRENT` pointer and previous-generation retirement.

Unit revision mirrors, pending selection, content-change re-embedding, stale deletion, writer locks, provider error classification, and bounded embedding concurrency remain. If profiling or crash-safety tests show the boundary is unsafe, move only the necessary lifecycle operations to a new xgoja Go provider.

### Phase 5: evaluation workbench

Status: deterministic-fixture and live-Ollama baselines complete; quality-benchmark and experiment-matrix work deferred.

Implement:

- query/judgment JSON schema;
- precision@K, recall@K, hit rate@K, MRR, and nDCG@K;
- dataset, plan, corpus, and generation fingerprints in JSON reports;
- per-query citations and component evidence;
- structural and minimum-signal regression assertions.

Citation validity, duplicate-unit rate as a reported metric, latency, environment capture, experiment matrices, Markdown comparisons, paired statistics, and production regression budgets remain future work.

Measure document strategy and retrieval quality before adding answer generation.

### Phase 6: optional answer-generation stage

Add a final Geppetto agent stage that receives selected citations. Keep it separate from retrieval metrics and make the prompt/result traceable to exact hit IDs. This phase is optional; a retrieval playground remains useful without it.

## 11. Testing and validation strategy

The checked-in executable suites are:

```bash
./scripts/run-playground-smoke.sh
./scripts/run-vector-playground-smoke.sh
./scripts/run-generation-lifecycle-smoke.sh
./scripts/run-evaluation-smoke.sh
./scripts/run-live-ollama-smoke.sh
```

Together they prove canonical fingerprints, diagnostics, unit/chunk offsets and citations, pluggable strategies, FAISS vector support, explicit fusion semantics, persistent reopen/reuse/retirement, exact metric contracts, four-mode evaluation, report assertions, and live Geppetto/Ollama profile persistence. The first four are offline; the live suite requires a running Ollama with `nomic-embed-text`. Generated binaries and indexes live under ignored `scripts/playground/dist/` and `scripts/playground/work/` paths.

### 11.1 Unit tests

| Area | Cases |
|---|---|
| Unit reducer | empty transcript; user only; assistant only; system rows; alternating roles; multiple sessions; Unicode; sidechain transitions when available. |
| Chunker | shorter than limit; exact limit; multiple windows; overlap 0; overlap size-1; invalid overlap; Unicode rune/byte offsets. |
| Identity | stable IDs survive ordinal shifts; tail growth keeps unit key but changes revision; strategy version changes fingerprint. |
| Anchor | center in member; center on boundary; center in separator; short final chunk. |
| RRF | one leg; two legs; duplicate chunks; unit collapse; ties; missing lexical/vector leg. |
| Diagnostics | missing source; wrong wrapper; dimension mismatch; stale manifest; incomplete generation. |

### 11.2 Integration tests

- Build a combined xgoja runtime from local providers.
- Convert at least one raw Codex/Pi/Claude session through `mt.importer()`.
- Index with explicitly selected deterministic embeddings and verify stable ordering.
- Build with the default local Ollama profile; reopen it for semantic search and evaluation without passing a new profile.
- Alter a persisted profile identity and assert reopen fails before querying.
- Reopen a persistent Bleve index.
- Run lexical, KNN, Bleve-native hybrid, and unit-RRF modes.
- Fetch context for every returned anchor.

### 11.3 Failure tests

- Embedding endpoint unavailable.
- Provider returns wrong vector dimension.
- One document exceeds provider limits.
- Process interrupted between build and activation.
- Source content changes after a build.
- Index exists but manifest fingerprint differs.
- FAISS unavailable in a vector build.
- Duplicate or missing stable source IDs.

### 11.4 Performance measurements

Record separately:

- normalization time;
- units and chunks per session;
- average and p95 unit/chunk length;
- embedding request count and batch utilization;
- index size;
- build throughput;
- lexical, KNN, fusion, and context-fetch latency;
- duplicate-unit rate in the top K;
- filtered under-fill rate.

Do not report one aggregate “RAG latency” because it hides the stage that needs work.

## 12. Decision records

### Decision: begin with composition, not a new Go RAG package

- **Context:** minitrace, Geppetto, Bleve, and xgoja already expose the required native primitives.
- **Options considered:** implement a new Go subsystem immediately; orchestrate existing providers in JavaScript; use only ad hoc standalone scripts.
- **Decision:** build a reusable JavaScript DSL on existing xgoja providers first.
- **Rationale:** the ticket proves both offline-fixture and real local-Ollama paths work without custom Go, while document/chunk/fusion vocabulary is still experimental.
- **Consequences:** iteration is fast and provider responsibilities remain clear; high-throughput incremental lifecycle work may later move to Go.
- **Status:** accepted and validated by the ticket implementation

### Decision: adopt assistant-run units as the baseline, not the only strategy

- **Context:** per-message assistant embeddings fragment narrative work and increase index cost.
- **Options considered:** per-turn documents; fixed sliding windows; user documents plus assistant runs.
- **Decision:** make the AgentsView-inspired user/run reducer the baseline and keep alternatives pluggable.
- **Rationale:** AgentsView provides both an implementation and strong corpus-scale evidence for this model.
- **Consequences:** citations require member offsets and anchoring; the active tail changes revision as it grows.
- **Status:** accepted and validated by the ticket implementation

### Decision: keep transcript storage and search indexes separate

- **Context:** minitrace is the normalized authority, while indexes are derived and disposable.
- **Options considered:** write vectors into minitrace’s normalized SQLite handle; maintain a separate Bleve index; copy all source state into one new database.
- **Decision:** use minitrace for authoritative normalized rows and a separate fingerprinted search index.
- **Rationale:** rebuilds and experiments cannot corrupt source transcripts, and each strategy can own its derived index.
- **Consequences:** manifests and reconciliation are required; source context is fetched after retrieval.
- **Status:** accepted and validated by the ticket implementation

### Decision: expose both Bleve-native and explicit unit-level fusion

- **Context:** Bleve can fuse text and vector scores internally, while AgentsView fuses at conversation-unit identity after independent legs.
- **Options considered:** use Bleve-native RRF only; reimplement all fusion only; expose named modes.
- **Decision:** expose both with explicit semantics and use unit-level RRF for AgentsView-compatible experiments.
- **Rationale:** native RRF is useful and fast, but chunk-level identity can duplicate long units and hide component ranks.
- **Consequences:** the DSL and evaluation output must name the fusion mode; tests must prevent accidental equivalence claims.
- **Status:** accepted and validated by the ticket implementation

### Decision: compiled plans and manifests are serializable data

- **Context:** builder callbacks and native handles cannot be persisted or compared safely.
- **Options considered:** serialize closures; persist arbitrary builder objects; compile to a plain plan.
- **Decision:** callbacks configure builders only; `.plan()` produces canonical JSON; opaque native handles live only at runtime.
- **Rationale:** this follows the successful researchctl and rag-evaluation-system separation between authoring handles and terminal representation.
- **Consequences:** every strategy needs a stable `describe()` contract; unsupported anonymous runtime behavior must be rejected.
- **Status:** accepted and validated by the ticket implementation

### Decision: no backwards-compatibility facade for ticket experiments

- **Context:** early scripts are evidence, not a public contract.
- **Options considered:** preserve every prototype name; add adapters when the DSL changes; make one hard-cut stable API after evaluation.
- **Decision:** do not add compatibility aliases or adapters. Move consumers with the chosen API.
- **Rationale:** compatibility code would freeze accidental shapes before the experiment vocabulary is validated.
- **Consequences:** scripts may be rewritten during Phase 1; changes must be documented in the diary and examples.
- **Status:** accepted for ticket experiments

## 13. Risks, alternatives, and mitigations

### Ticket baseline boundaries

An intern should treat these as explicit constraints, not hidden bugs:

- Persistent generation builds default to the local `ollama-nomic-embedding` profile. Offline smokes opt into `deterministic-hash-smoke-only`; those metric values do not measure semantic model quality.
- Unit keys are deterministic from session ID, kind, and ordinal range; insertion-induced ordinal shifts can change them.
- Active-open compatibility checks the persisted provider, profile slug, model name, and dimensions. A production adapter should additionally pin model artifact/version identity where the provider can expose it.
- The generation store assumes one writer and relies on an unrestricted host `fs` module. A production wrapper needs a lock/lease and an approved root sandbox.
- There is no source deletion reconciliation, page-oriented streaming, retention/pruning command, or rollback command.
- FAISS and CGO are required for the persistent vector host used here.
- The evaluation fixture is not a benchmark and does not yet record latency or citation-validity metrics.

### FAISS portability

Bleve vectors currently require a build tag and native FAISS libraries. This is proven on the current machine but adds distribution complexity.

Mitigations:

- keep a text-only xgoja spec;
- keep deterministic in-memory vector tests;
- make vector support an inspected runtime capability;
- evaluate a pure-Go or sqlite-vec provider later if distribution becomes more important than Bleve integration.

### Synchronous embedding calls

The current Geppetto JS API exposes synchronous `embed` and `embedBatch`. Large builds can monopolize the runtime and need careful batching.

Mitigations:

- prefer `embedBatch`;
- make batch size explicit in the plan;
- keep cancellation at command/context level;
- move the bounded concurrent build loop to a Go provider only if measurements justify it.

### JavaScript memory pressure

The prototype materializes rows, units, chunks, and vectors. That is correct for exploration but not million-message corpora.

Mitigations:

- add page-oriented source APIs;
- batch index writes and release vectors after each batch;
- profile before changing boundaries;
- preserve iterable contracts so a streaming provider can replace array materialization later.

### Documentation/runtime drift

Installed CLI help may lag local source, as observed for `gp.embeddings`.

Mitigations:

- pin revisions;
- generate the runtime used by the experiment;
- smoke-test capability surfaces;
- generate TypeScript declarations and enforce declaration/runtime parity.

### Hidden semantic differences

“Hybrid RRF” can mean chunk-level Bleve fusion or unit-level AgentsView fusion.

Mitigations:

- name algorithms and identity levels in plans/results;
- retain component ranks;
- use golden retrieval cases where duplicate chunks change the order.

### Security and privacy

Transcripts contain source code, prompts, file paths, tool outputs, and possibly secrets. Remote embeddings transmit chunk content.

Mitigations:

- default examples to local Ollama profiles;
- require an explicit remote profile for external providers;
- record provider type in the plan;
- add redaction and corpus-scope policies before production indexing;
- never print API keys or full sensitive chunks in logs.

## 14. Open questions and current answers

The ticket answered the architecture questions about composition, identity shape, fusion semantics, single-writer activation, and evaluation plumbing. The following product and scale questions remain:

1. Which repository should own the stable JavaScript `rag` library: go-minitrace, goja-bleve, a new xgoja provider-shipped source package, or a dedicated playground repository?
2. Should minitrace expose a blessed `RAGTurnRows` recipe with stable IDs and lineage, or should the DSL query normalized tables directly?
3. Which stable per-turn identifier is available across every minitrace adapter? If none, what deterministic fallback should supplement `(session_id, turn_index)`?
4. Should thinking text be embedded, excluded, or indexed in a separate field/strategy?
5. Should tool calls be embedded as assistant content, separate tool documents, or lexical-only fields?
6. Is FAISS-backed Bleve acceptable for distribution, or is a pure-Go/sqlite-vec backend required?
7. Which additional local embedding profiles and model artifact/version identifiers should enter the first comparative evaluation matrix?
8. Does subordinate/sidechain lineage exist uniformly enough in minitrace to reproduce AgentsView ranking, or should it remain an optional classifier?
9. The two-query `transcript-rag-playground-smoke-v1` dataset proves plumbing only. What curated corpus, query families, negative cases, and adjudication process will define “better” chunking for the first quality milestone?
10. Single-writer generation management works in JavaScript. What measured build volume, memory pressure, concurrency requirement, or crash-recovery failure should trigger moving a specific lifecycle operation to Go?

## 15. Reference map

### AgentsView

- `/home/manuel/code/others/llms/agentsview/docs/semantic-search-internals.md` — primary architecture and invariants.
- `/home/manuel/code/others/llms/agentsview/docs/semantic-search.md` — user behavior, result shape, and limitations.
- `/home/manuel/code/others/llms/agentsview/internal/db/messages.go:366` — embeddable unit schema and reducer.
- `/home/manuel/code/others/llms/agentsview/internal/vector/index.go:29` — mirror schema, `IndexSpec`, chunk overlap, and index open.
- `/home/manuel/code/others/llms/agentsview/internal/vector/mirror.go:102` — identities, revisions, and reconciliation.
- `/home/manuel/code/others/llms/agentsview/internal/vector/build.go:21` — build options, refresh, fill, and activation.
- `/home/manuel/code/others/llms/agentsview/internal/vector/search.go:91` — KNN search, hydration, chunk anchoring, and unit lookup.
- `/home/manuel/code/others/llms/agentsview/internal/db/search_content.go:716` — semantic over-fetch, scope, unit-keyed RRF, and hybrid legs.

### xgoja and goja patterns

- `/home/manuel/code/wesen/go-go-golems/go-go-goja/cmd/xgoja/doc/17-xgoja-v2-reference.md` — v2 providers, runtime modules, sources, commands, and artifacts.
- `/home/manuel/code/wesen/go-go-golems/go-go-goja/cmd/xgoja/doc/11-provider-runtime-config-and-host-services.md` — runtime construction and provider services.
- Ticket `scripts/artifacts/cli-help/goja-repl--designing-dsls-with-go-go-goja.txt` — local DSL design catalogue captured from CLI help.
- Ticket `scripts/artifacts/cli-help/goja-repl--db-module.txt` — writable database module surface and constraints.

### go-minitrace

- `/home/manuel/code/wesen/go-go-golems/go-minitrace/pkg/doc/js-api-reference.md` — complete JavaScript API.
- `/home/manuel/code/wesen/go-go-golems/go-minitrace/pkg/minitracejs/module.go:13` — module exports.
- `/home/manuel/code/wesen/go-go-golems/go-minitrace/pkg/minitracejs/query_view_session.go:11` — query, view, and session builders.
- `/home/manuel/code/wesen/go-go-golems/go-minitrace/pkg/minitracedb/schema.go:237` — normalized turns table.
- `/home/manuel/code/wesen/go-go-golems/go-minitrace/examples/xgoja/minitrace-jsverbs/xgoja.yaml` — xgoja provider composition example.
- `/home/manuel/code/wesen/go-go-golems/go-minitrace/examples/xgoja/minitrace-jsverbs/verbs/inspect.js` — JavaScript transcript query examples.

### Geppetto

- `/home/manuel/code/wesen/go-go-golems/geppetto/pkg/js/modules/geppetto/module.go:27` — module options and exports.
- `/home/manuel/code/wesen/go-go-golems/geppetto/pkg/js/modules/geppetto/api_embeddings.go` — embedding provider wrapper.
- `/home/manuel/code/wesen/go-go-golems/geppetto/pkg/js/modules/geppetto/spec/geppetto.d.ts.tmpl:122` — embedding TypeScript contract.
- `/home/manuel/code/wesen/go-go-golems/geppetto/pkg/embeddings` — provider, batch, cache, OpenAI, and Ollama implementation.
- `/home/manuel/code/wesen/go-go-golems/geppetto/pkg/doc/topics/06-embeddings.md` — embedding concepts and profiles.
- `/home/manuel/code/wesen/go-go-golems/geppetto/pkg/doc/topics/13-js-api-reference.md` — JavaScript API source documentation.

### goja-bleve

- `/home/manuel/code/wesen/go-go-golems/goja-bleve/README.md` — API and vector build overview.
- `/home/manuel/code/wesen/go-go-golems/goja-bleve/pkg/module.go:41` — generated TypeScript API contract.
- `/home/manuel/code/wesen/go-go-golems/goja-bleve/pkg/xgoja/providers/bleve/bleve.go` — xgoja provider.
- `/home/manuel/code/wesen/go-go-golems/goja-bleve/examples/hybrid-rrf.js` — RRF request example.
- `/home/manuel/code/wesen/go-go-golems/goja-bleve/cmd/goja-bleve/xgoja_embed/jsverbs/goja_bleve_bundled_verbs/rag.js` — existing Geppetto embeddings plus Bleve RAG composition.
- `/home/manuel/code/wesen/go-go-golems/goja-bleve/docs/faiss-xgoja-playbook.md` — native vector build requirements.

### Fluent builder comparators

- `/home/manuel/workspaces/2026-06-30/benchmark-cpu-inference/researchctl/pkg/gojamodules/researchctl/builders.go` — fluent mutation and configurator callbacks.
- `/home/manuel/workspaces/2026-06-30/benchmark-cpu-inference/researchctl/pkg/gojamodules/researchctl/module.go` — module registration and declarations.
- `/home/manuel/workspaces/2026-06-30/benchmark-cpu-inference/researchctl/pkg/xgoja/providers/researchctl/doc/researchctl-js-api-reference.md` — API documentation style.
- `/home/manuel/workspaces/2026-07-03/improve-rag-evaluation-system/rag-evaluation-system/ttmp/2026/07/05/GOJA-DSL-PLAYBOOK--goja-fluent-builder-dsl-playbook-base-research-and-resource-catalogue/design-doc/05-rag-evaluation-system-dsl-overhaul-design-and-implementation-guide.md` — typed intent, fluent API, validation, and hard-cutover design.

### Ticket experiments

- `scripts/capture-cli-help.sh` — reproducible CLI documentation capture.
- `scripts/playground/xgoja.yaml` — combined text/non-vector runtime.
- `scripts/playground/xgoja-vectors.yaml` — combined FAISS vector runtime.
- `scripts/playground/verbs/lib/rag.js` — JavaScript pipeline prototype.
- `scripts/playground/verbs/lib/bleve-rag.js` — persistent Bleve mapping, four retrieval modes, unit collapse, and explicit RRF.
- `scripts/playground/verbs/lib/generations.js` — generation IDs, manifests, transitions, activation, and reopen.
- `scripts/playground/verbs/lib/evaluation.js` — judgment validation and retrieval metrics.
- `scripts/playground/verbs/playground.js` — document/chunk/search jsverbs.
- `scripts/playground/verbs/vector.js` — Bleve hybrid vector jsverb.
- `scripts/playground/verbs/generations.js` — build/search/status/lifecycle jsverbs.
- `scripts/playground/verbs/evaluation.js` — evaluation/report jsverbs.
- `scripts/playground/fixtures/evaluation.json` — smoke-only graded unit judgments.
- `scripts/run-playground-smoke.sh` — non-network composition smoke.
- `scripts/run-vector-playground-smoke.sh` — FAISS-backed hybrid smoke.
- `scripts/run-generation-lifecycle-smoke.sh` — reopen, reuse, activation, and retirement smoke.
- `scripts/run-evaluation-smoke.sh` — metric, four-mode report, and assertion smoke.

Implemented schema names:

- `transcript-rag-plan/v1` — canonical transcript pipeline plan.
- `transcript-rag-build-plan/v1` — transcript plan plus embedder and persistent index specification.
- `transcript-rag-generation/v1` — durable lifecycle manifest.
- `transcript-rag-evaluation/v1` — query and graded unit judgments.
- `transcript-rag-evaluation-report/v1` — attributable per-mode experiment results.
