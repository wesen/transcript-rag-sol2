---
Title: Investigation diary
Ticket: TRANSCRIPT-RAG-PLAYGROUND
Status: complete
Topics:
    - rag
    - javascript
    - transcripts
    - vector-search
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-playground-smoke.sh
      Note: Reproduces base pipeline and stable-contract diary checkpoints
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-vector-playground-smoke.sh
      Note: Reproduces FAISS vector and explicit fusion diary checkpoints
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-generation-lifecycle-smoke.sh
      Note: Reproduces generation reopen, reuse, activation, and retirement checkpoints
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-evaluation-smoke.sh
      Note: Reproduces metric, four-mode report, and evaluation assertion checkpoints
    - Path: docs://2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-live-ollama-smoke.sh
      Note: Reproduces real Geppetto profile resolution, Ollama embedding, persisted reopen, search, and evaluation
ExternalSources: []
Summary: Chronological evidence, commands, experiments, failures, and review guidance for the AgentsView-inspired JavaScript transcript RAG playground.
LastUpdated: 2026-07-09T17:53:35.612763431-04:00
WhatFor: Reproduce the research, understand why the design changed, and continue the playground implementation without rediscovering source/API constraints.
WhenToUse: Read alongside the main design document during review, implementation, or troubleshooting of the ticket experiments.
---


# Investigation diary

## Goal

Record how the AgentsView transcript RAG design was analyzed, how the local xgoja/minitrace/Geppetto/Bleve capabilities were verified, what failed, and how the resulting implementation recommendation was derived.

## Step 1: Create the ticket and establish constraints

I created a new docmgr workspace before doing substantive research so every conclusion, script, generated API capture, and experiment had a stable home. The ticket is `TRANSCRIPT-RAG-PLAYGROUND`, titled “AgentsView-inspired JavaScript transcript RAG playground.”

I also checked the workspace and all target repositories before writing. The workspace had no existing ticket. The requested AgentsView, Geppetto, researchctl, and rag-evaluation-system directories were present, as were `docmgr`, `remarquee`, `xgoja`, `goja-repl`, `pinocchio`, and `go-minitrace` executables.

### Prompt Context

**User prompt (verbatim):**

> reate a new docmgr ticket to analyze how ~/code/others/llms/agentsview/ does RAG and how this can be used using `xgoja help --all` and `goja-repl help --all` and `pinocchio help --all` (which has the    
> JS API doc for geppetto, see ~/code/wesen/go-go-golems/geppetto) to recreate something similar, using also the xgoja `go-minitrace help --all` JS API.                                                      
>                                                                                                                                                                                                            
> Create  a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet point sand   
> pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable.                                                   
>                                                                                                                                                                                                            
>                                                                                                                                                                                                            
> Store every script and experiment you write in the scripts folder of the ticket.   
>
> The goal is to have a JS exploration plyagrund with which we can quickly iterate over various chunking  / embedding / searching APIs by combining the primitives we have, and follow the agentsview approach. If possible I want to avoid writing custom go code, although that might be necessary to provide a useful reusable DSL for working with transcripts and vector search. 
>
> Look at modern fluent builder composable JS API designs like in /home/manuel/workspaces/2026-06-30/benchmark-cpu-inference/researchctl or /home/manuel/workspaces/2026-07-03/improve-rag-evaluation-system/rag-evaluation-system

**Assistant interpretation:** Create a new ticket containing an exhaustive, evidence-backed, intern-oriented design for a JavaScript-first transcript RAG playground; use the four CLI help surfaces plus local repositories; keep all experiments under the ticket; validate a low-Go composition if possible; and publish the final bundle to reMarkable.

**Inferred user intent:** Establish a practical architecture and runnable starting point for rapid chunking, embedding, search, and evaluation experiments without prematurely committing to a custom Go implementation.

### What I did

- Ran `docmgr status --summary-only`.
- Inspected the workspace with `git status --short` and `find`.
- Verified all requested repositories and tools.
- Added vocabulary topics: `rag`, `javascript`, `transcripts`, and `vector-search`.
- Created the ticket, primary design document, and diary.

### Why

- The ticket-first workflow prevents temporary research from leaking outside the requested workspace.
- Explicit topics let `docmgr doctor` validate and index the resulting documents.
- Tool and repository checks distinguish missing prerequisites from design problems.

### What worked

- Ticket creation produced `index.md`, `tasks.md`, `changelog.md`, the design document, the diary, and standard directories.
- Every target repository and executable was available.

### What didn't work

- N/A.

### What I learned

- The current workspace was intentionally empty except for docmgr scaffolding, so the ticket could be created without colliding with prior work.
- The correct ticket root is `ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground`.

### What was tricky to build

- The main constraint was procedural: scripts and experiments could not be scattered across `/tmp` or source repositories. I reserved the ticket `scripts/` tree for both source and generated CLI evidence.

### What warrants a second pair of eyes

- Confirm the ticket ID and title are the desired long-term names before implementation work starts in another repository.

### What should be done in the future

- N/A.

### Code review instructions

- Start at the ticket `index.md` and confirm the generated document links and topics.
- Run `docmgr status --summary-only` from the workspace root.

### Technical details

Commands:

```bash
docmgr ticket create-ticket \
  --ticket TRANSCRIPT-RAG-PLAYGROUND \
  --title "AgentsView-inspired JavaScript transcript RAG playground" \
  --topics rag,javascript,transcripts,vector-search
```

## Step 2: Capture APIs and map AgentsView's retrieval invariants

I wrote `scripts/capture-cli-help.sh` and used it to capture the requested `help --all` indexes plus the relevant detailed topics. The resulting evidence corpus is more than ten thousand lines and lives under `scripts/artifacts/cli-help/`.

I then read AgentsView’s semantic-search documents and traced their claims into `internal/db`, `internal/vector`, configuration, command, and test files. The central insight was that its quality comes from a transcript-specific unit model, stable identities, generation lifecycle, and unit-level fusion—not merely from calling an embedding endpoint.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Use local CLI documentation and line-anchored source evidence to explain both the reusable primitives and AgentsView’s exact retrieval behavior.

**Inferred user intent:** Avoid a shallow “add embeddings and cosine search” design; identify the architectural details required for a useful transcript system.

### What I did

- Captured top-level help indexes for xgoja, goja-repl, pinocchio, and go-minitrace.
- Captured detailed xgoja v2, provider lifecycle, DSL, database, minitrace, Geppetto, embeddings, and schema topics.
- Read `docs/semantic-search-internals.md` and `docs/semantic-search.md` in AgentsView.
- Traced unit reduction, mirror schema, chunking, build, KNN hydration, semantic filtering, and hybrid RRF to source.
- Recorded repository revisions.
- Inspected Geppetto’s JavaScript module, embedding wrapper, provider, and TypeScript declaration.
- Inspected go-minitrace exports, normalized schema, query recipes, DB/session builders, and xgoja example.

### Why

- CLI help documents the intended public API, while source establishes the runtime contract and reveals drift.
- AgentsView’s docs are unusually detailed, but line-level source evidence was needed before recommending that its invariants be copied.

### What worked

- `scripts/capture-cli-help.sh` produced 10,297 lines after adding database and filesystem topics.
- AgentsView’s documentation aligned closely with source: user/run reduction, 15 percent chunk overlap, mirror/generation schema, unit-keyed RRF, subordinate penalty, and anchored citations all had concrete implementations.
- Geppetto source confirmed `gp.embeddings(settings).embed`, `embedBatch`, and `model`.
- go-minitrace exposed enough normalized turn data to implement document strategies in JavaScript.

### What didn't work

- `xgoja run --help` failed because xgoja is a generator and has no top-level `run` command:

```text
Error: unknown command "run" for "xgoja"
Run 'xgoja --help' for usage.
```

- The installed `pinocchio help geppetto-js-api-reference` did not document `gp.embeddings`, although the checked-out Geppetto source and TypeScript declaration did.
- A broad initial `rg` across all repositories produced truncated output; subsequent reads were narrowed to named packages, symbols, and line ranges.

### What I learned

- xgoja generates binaries whose built-in command surfaces may include `run`, `eval`, `repl`, or `jsverbs`; xgoja itself does not execute JavaScript.
- The local Geppetto runtime can be newer than installed Pinocchio help. The runtime built by the experiment, not a separate installed help page, must be smoke-tested.
- AgentsView reduces approximately 1.1 million assistant messages to about 44,000 runs in its observed corpus. That empirical result makes assistant-run units the correct baseline experiment.
- AgentsView hybrid search fuses at unit identity, even though its FTS leg starts at message identity.

### What was tricky to build

- The boundary between observed and inferred behavior required care. For example, Bleve can perform RRF internally, but that is not automatically equivalent to AgentsView because Bleve’s indexed identity may be a chunk rather than a conversation unit.
- Repository state was not uniformly clean. Geppetto already had `UU ttmp/vocabulary.yaml` and unrelated untracked ticket files; I treated it as read-only evidence and made no changes there.

### What warrants a second pair of eyes

- Verify whether the installed Pinocchio help should be regenerated from current Geppetto docs.
- Review the recommendation to treat source/tests/declarations as authoritative for `gp.embeddings` in this local build.
- Confirm that minitrace’s normalized turn identity is stable enough across adapters for incremental unit keys.

### What should be done in the future

- Add a runtime/declaration parity test to the eventual playground build.
- Update Geppetto’s public JavaScript API help to mention embeddings if the omission still exists upstream.

### Code review instructions

- Start with `scripts/capture-cli-help.sh` and inspect the generated `cli-help` directory.
- Read the AgentsView references listed in the primary design document.
- Validate the embedding surface in `geppetto/pkg/js/modules/geppetto/api_embeddings.go` and `spec/geppetto.d.ts.tmpl`.

### Technical details

Key commands:

```bash
xgoja help --all
goja-repl help --all
pinocchio help --all
go-minitrace help --all
```

## Step 3: Build a no-custom-Go JavaScript composition prototype

I created an xgoja v2 spec that selects the go-minitrace and Geppetto providers and embeds ticket-local jsverbs. The JavaScript library implements a fluent pipeline, a minitrace source, AgentsView-style user/assistant-run reduction, overlapping rune chunks, an offline deterministic embedder, an in-memory cosine index, and a Geppetto embedding adapter.

The non-vector smoke proves that transcript parsing, pipeline composition, profile resolution, and embedding-provider construction can coexist in one generated runtime. It intentionally does not send network requests or read environment variables.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Test the claim that a useful playground can be assembled with JavaScript plus existing xgoja providers before recommending custom Go.

**Inferred user intent:** Receive an implementation guide grounded in something runnable, not only conceptual API sketches.

### What I did

- Added `scripts/playground/xgoja.yaml`.
- Added a ticket-local embedding profile with an Ollama configuration shape.
- Added `verbs/lib/rag.js`, `verbs/playground.js`, and a minitrace fixture.
- Added `scripts/run-playground-smoke.sh`.
- Ran xgoja doctor, build, document inspection, offline search, and Geppetto model inspection.

### Why

- A deterministic embedder isolates pipeline semantics from provider availability.
- Inspecting `gp.embeddings(settings).model()` proves the native wrapper exists without sending transcript content to a provider.
- A fluent prototype tests the ergonomics borrowed from researchctl and the rag-evaluation-system DSL work.

### What worked

- xgoja doctor validated provider replacements and static imports.
- xgoja built the generated binary without a handwritten Go entrypoint.
- The final fixture produced eight normalized rows, four units, and seven chunks.
- The assistant run correctly spanned turns 2, 3, and 5 while an intervening system row did not split it.
- The Geppetto adapter reported `nomic-embed-text`, 768 dimensions, and both single/batch methods without network I/O.

### What didn't work

- The first upstream minitrace sample contained role-only turns with no content. The initial smoke therefore reported one normalized row, zero units, and zero chunks. This was not a runtime defect; the fixture was unsuitable for a chunking test.
- I replaced that dependency with a ticket-local content-rich fixture so the test documents its assumptions.

### What I learned

- go-minitrace’s `mt.session().File(...).Open()` plus bounded SQL is sufficient for early document-strategy work.
- System rows can be ignored without splitting an assistant run, matching AgentsView’s “excluded rows are invisible” reducer principle.
- The fluent pipeline remains understandable when native handles are confined to source/embedder/index adapters.

### What was tricky to build

- JavaScript string length is UTF-16 code units, while AgentsView chunks by Unicode runes. The prototype uses `Array.from(text)` for code-point-oriented windows. A production implementation still needs explicit byte and rune offsets for anchoring.
- The deterministic hash embedder is deliberately not semantic. Its warning is returned with search results to prevent accidental quality claims.

### What warrants a second pair of eyes

- Review Unicode behavior for combining characters and surrogate pairs.
- Confirm whether system rows should be ignored, indexed separately, or allowed to split runs in any alternative strategy.
- Confirm whether profile fixtures belong in the eventual library or only in test assets.

### What should be done in the future

- Add unit tests for stable IDs, member offsets, Unicode windows, and anchor selection.
- Replace array materialization with page-oriented processing before large corpora.

### Code review instructions

- Start in `scripts/playground/verbs/lib/rag.js` at `pipeline()` and follow source → documents → chunker → embedder → index.
- Run `scripts/run-playground-smoke.sh`.
- Expect `unitCount: 4`, `chunkCount: 7`, and a Geppetto model response with no request sent.

### Technical details

Validated chain:

```text
minitrace fixture
  → normalized turns query
  → user/run reducer
  → overlapping rune chunks
  → deterministic embeddings
  → in-memory cosine search
```

## Step 4: Discover and validate goja-bleve vector/hybrid search

While checking what native functionality would still require custom Go, I found that `goja-bleve` already exposes text indexing, vector fields, KNN, and RRF/RSF hybrid scoring through a fluent JavaScript API. It also has an existing Geppetto embedding plus Bleve RAG jsverb.

I added goja-bleve to the generated runtime and created a separate vector xgoja spec with the `vectors` build tag and FAISS linker configuration. The final smoke indexes the ticket’s seven chunks, runs lexical plus KNN retrieval with Bleve RRF, and collapses returned chunks to distinct conversation units.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Explore existing local vector-search primitives before proposing a new Go module, and validate the best candidate in the same xgoja playground.

**Inferred user intent:** Reuse mature local components where possible while preserving the freedom to experiment with retrieval semantics.

### What I did

- Read goja-bleve README, provider, TypeScript declaration, examples, FAISS playbook, and existing RAG jsverb.
- Verified `/usr/local/lib/libfaiss.so` and `libfaiss_c.so` are installed.
- Added goja-bleve to both xgoja specs.
- Added `xgoja-vectors.yaml`, `verbs/vector.js`, and `run-vector-playground-smoke.sh`.
- Built a FAISS-enabled generated binary and ran a hybrid search.

### Why

- Bleve supplies the native vector and lexical engine that the initial JavaScript-only prototype lacked.
- A separate vector spec keeps a text/non-vector build usable on machines without FAISS.
- The deterministic embedder tests KNN and fusion mechanics without external services.

### What worked

- xgoja doctor resolved minitrace, Geppetto, and goja-bleve local providers.
- The CGO/FAISS vector binary built successfully.
- The final result reported `vectorSupport: true`, seven indexed chunks, RRF scores, and three unit-collapsed hits.
- No custom Go code or environment-variable reads were needed.

### What didn't work

- The first shell invocation used the wrong jsverb package path and failed:

```text
Error: unknown flag: --chunk-size
```

  Inspecting generated help showed that `vector.js` was mounted as package `vector`, not `rag`. The script was corrected from `playground rag vector-search` to `playground vector vector-search`.

- The first runtime execution then exposed a declaration/runtime mismatch:

```text
Error: TypeError: Object has no member 'name' at vectorSearch (/vector.js:36:53(132))
```

  The TypeScript declaration documents `IndexBuilder.name(name)`, but the current memory builder object lacked it. The optional `.name(...)` call was removed, the binary rebuilt, and the smoke passed.

### What I learned

- The initial production-shaped playground can compose existing providers; a new Go RAG layer is not necessary to start.
- Bleve-native RRF operates at indexed-document identity. Because the prototype indexes chunks, it is not identical to AgentsView’s unit-level fusion.
- The durable DSL should expose named fusion modes and preserve component ranks rather than silently calling every mode “hybrid.”
- Generated help is a useful runtime truth source for jsverb command paths.

### What was tricky to build

- FAISS vector support is build-time gated. The xgoja v2 spec needed `go.tags`, `go.ldflags`, `CGO_ENABLED`, and `CGO_LDFLAGS`; a normal non-vector binary must remain available.
- The documented `.name(...)` method was not present at runtime. Removing optional sugar was safer than patching another repository during this research ticket.
- Post-search unit collapse prevents duplicate chunks in the returned list, but fusion still happened at chunk rank. The design document explicitly preserves this semantic difference.

### What warrants a second pair of eyes

- Investigate the goja-bleve `IndexBuilder.name` declaration/runtime mismatch upstream.
- Review whether FAISS is acceptable for target distribution.
- Review the proposal to implement explicit unit-level RRF in JavaScript for AgentsView-compatible experiments.

### What should be done in the future

- Add a golden test where chunk-level and unit-level RRF produce different orders.
- Add a live local Ollama smoke only as an explicit, opt-in test.
- Evaluate reopening a persistent Bleve index and crash-safe generation activation.

### Code review instructions

- Read `scripts/playground/xgoja-vectors.yaml` for native build inputs.
- Read `scripts/playground/verbs/vector.js` for mapping, batch indexing, KNN, RRF, and unit collapse.
- Run `scripts/run-vector-playground-smoke.sh` on a machine with FAISS installed.
- Verify `vectorSupport: true`, `indexedChunks: 7`, and three hits.

### Technical details

Final search shape:

```javascript
bleve.search()
  .query(bleve.match(query).field("text"))
  .knn("embedding", embedder.embed(query), 10, 1.0)
  .score("rrf")
  .scoreRankConstant(60)
  .scoreWindowSize(chunkCount)
  .build();
```

## Step 5: Write the design and prepare ticket delivery

I converted the evidence and experiment results into one intern-facing design document. It begins with definitions and a reading guide, then explains AgentsView’s architecture, catalogs existing APIs, identifies gaps, proposes the layered JavaScript/native design, specifies contracts and pseudocode, records decisions, and gives phased implementation and test plans.

The most material design change caused by the experiments is the recommendation to use minitrace + Geppetto + goja-bleve through xgoja before writing a new Go provider. The design still identifies the precise lifecycle and streaming responsibilities that may justify Go later.

### Prompt Context

**User prompt (verbatim):** (see Step 1)

**Assistant interpretation:** Produce the requested clear, technical, long-form deliverable and keep ticket bookkeeping consistent before reMarkable publication.

**Inferred user intent:** Give a new intern enough context and concrete direction to implement the system without needing oral history.

### What I did

- Replaced the generated design template with the complete analysis/design/implementation guide.
- Added diagrams, pseudocode, API contracts, decision records, risks, open questions, and file references.
- Wrote this chronological diary.
- Prepared to relate files, update tasks/changelog, run doctor, and upload the bundle.

### Why

- The implementation guide must explain both what to build and why each boundary exists.
- Decision records prevent future readers from re-litigating composition versus custom Go without seeing the experiment evidence.

### What worked

- The design connects every major recommendation to source files or a successful ticket-local smoke.
- The proposed API retains fluent ergonomics without persisting callbacks or opaque handles.

### What didn't work

- N/A at this stage. Delivery validation is recorded below after it completes.

### What I learned

- The remaining hard problem is lifecycle and identity semantics, not basic access to embeddings or vector search.
- A playground needs named algorithms and inspectable plans; otherwise subtly different hybrid modes become impossible to compare.

### What was tricky to build

- The document had to be exhaustive without presenting the prototype as production-ready. Each proven result is separated from remaining gaps such as member anchoring, stable IDs, generation activation, and large-corpus streaming.

### What warrants a second pair of eyes

- Review the ten open questions in the design, especially repository ownership, stable turn IDs, FAISS portability, and the first evaluation corpus.
- Review whether the phased point for introducing a Go provider is sufficiently evidence-based.

### What should be done in the future

- Begin Phase 1 only after choosing the owning repository and first relevance-judgment corpus.

### Code review instructions

- Read the design’s executive summary, Sections 7-10, and decision records first.
- Cross-check claims through the reference map.
- Run both smoke scripts.

### Technical details

Delivery status will be finalized after:

```bash
docmgr doctor --ticket TRANSCRIPT-RAG-PLAYGROUND --stale-after 30
remarquee upload bundle --dry-run ...
remarquee upload bundle ...
remarquee cloud ls /ai/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND --long --non-interactive
```

## Step 6: Implement stable pipeline and transcript contracts

After the user asked to proceed task by task, I converted the design phases into seven stable-ID docmgr tasks. I first reran both baseline smokes and committed the research, captured help, design guide, diary, and prototype as commit `94ab10c` (`Document transcript RAG design and prototype`). Generated xgoja binaries are excluded by the playground-local `.gitignore`.

I then replaced the proof-of-concept identifiers and loose component checks with explicit v1 contracts. This step stays entirely in JavaScript: no custom Go package or compatibility layer was added.

### Prompt Context

**User prompt (verbatim):**

> Implement, task by task, keep a detailed diary as you work, commit at appropriate intervals.

**Assistant interpretation:** Implement the proposed system in independently testable ticket tasks, preserve a chronological engineering record, and make focused Git checkpoints after passing relevant validation.

**Inferred user intent:** Turn the research artifact into a usable exploration framework without losing the evidence and rationale that led to its design.

### What I did

- Added a canonical JSON encoder and a dependency-free SHA-256 implementation.
- Added stable plan and corpus fingerprints with explicit `transcript-rag-plan/v1` schema metadata.
- Added `pipeline().validate()` structured diagnostics and `PipelineValidationError` failures for compile-time misuse.
- Replaced delimiter-sensitive keys with URL-escaped, versioned unit and chunk keys.
- Added per-unit and per-member content hashes, rune offsets, and UTF-8 byte offsets.
- Added chunk member intersections, center-selected anchor ordinals, and normalized citation objects.
- Added an individual-turn document strategy and whole-unit chunker beside the AgentsView-run and overlapping-rune strategies.
- Added a row-backed source adapter so algorithms can be tested without a database.
- Added `rag-tests contract-tests`, a deterministic self-test verb with seven checks.
- Extended the ordinary smoke to execute the contract suite and reran the FAISS/Bleve smoke as a regression test.

### Why

- Plan fingerprints make two experiment results comparable only when their algorithmic inputs actually match.
- Stable identity must be independent of mutable content; content hashes separately reveal changed documents.
- Rune offsets match the chunker’s unit of measurement, while byte offsets make citations useful to tools that address UTF-8 source files.
- Strategy objects make chunking and document grouping interchangeable without embedding callbacks or runtime handles in persisted plans.
- Structured diagnostics are easier for an intern and future CLI/UI layers to render than arbitrary thrown strings.

### What worked

- `sha256("abc")` matched the standard vector `ba7816bf...15ad`.
- Canonical fingerprints were identical for objects with different key insertion order.
- An empty search pipeline returned exactly five missing-component diagnostics.
- A Unicode fixture proved rune and byte offsets differ and both terminate at the correct source boundary.
- Assistant members separated by a tool row stayed in one AgentsView-style run, while the tool payload was not indexed.
- Every chunk anchor belonged to the chunk’s intersecting members.
- Changing to individual turns plus whole-unit chunks changed the plan fingerprint and produced one chunk per unit.
- `run-playground-smoke.sh` and `run-vector-playground-smoke.sh` both passed after the identity migration.

### What didn't work

- No implementation failure occurred in this step. The first version of the new contract suite passed in the generated xgoja runtime.

### What I learned

- Pure JavaScript is sufficient for deterministic identity and plan hashing; this concern does not justify a Go provider.
- Stable document keys and content hashes answer different questions and both are required: “is this the same logical unit?” versus “does it still contain the same text?”
- Offset correctness needs a non-ASCII fixture. ASCII-only tests would have hidden byte/rune confusion.

### What was tricky to build

- JavaScript string indices count UTF-16 code units, not Unicode code points or UTF-8 bytes. The implementation iterates code points with `Array.from` and builds an explicit rune-to-byte prefix table for each unit.
- A chunk can cross the blank-line separator between members. Citation membership therefore uses interval intersection, and the anchor is selected by distance between the chunk center and each intersecting member center.
- A plan fingerprint must exclude instance-specific source paths while retaining the source schema. The plan records `minitrace-file` plus `turns-v1`; the runtime snapshot separately reports the concrete file path.

### What warrants a second pair of eyes

- Confirm that assistant messages separated by tool records should remain in the same logical run for every importer.
- Confirm that URL-escaped session IDs and ordinal ranges are the desired permanent v1 key scheme before indexing a large corpus.
- Review whether the pure-JavaScript SHA-256 should eventually be replaced by a standard core module once every generated host guarantees one.

### What should be done in the future

- Add source adapters for multiple sessions and query-selected subsets.
- Add sentence/token-aware chunkers using the same offset contract.
- Carry citation metadata through the Bleve document mapping and normalized search results.

### Code review instructions

- Review `scripts/playground/verbs/lib/rag.js`, especially `createUnit`, `chunkFromRange`, `diagnose`, and `makePlan`.
- Review `scripts/playground/verbs/selftest.js` for the executable contract examples.
- Run `scripts/run-playground-smoke.sh`; the final command must report seven passing checks.
- Run `scripts/run-vector-playground-smoke.sh`; it must still report `vectorSupport: true` and seven indexed chunks.

### Technical details

Validation commands:

```bash
./ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-playground-smoke.sh
./ttmp/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND--agentsview-inspired-javascript-transcript-rag-playground/scripts/run-vector-playground-smoke.sh
```

Representative stable identities:

```text
unit:v1/assistant-run/transcript-rag-playground-sample/2-5
unit:v1/assistant-run/transcript-rag-playground-sample/2-5/chunk/1
```

**Commit (implementation):** `bf69e4c` — `Implement stable transcript RAG contracts`

## Step 7: Implement explicit Bleve retrieval modes and unit-level fusion

I extracted Bleve indexing/searching from the demo verb into a reusable adapter. The adapter exposes four deliberately named retrieval modes: `lexical`, `semantic`, `native-rrf`, and `unit-rrf`. The distinction is important because Bleve-native RRF fuses chunk documents, whereas the AgentsView-compatible path collapses each component ranking to conversation units before computing RRF.

### Prompt Context

**User prompt (verbatim):** (see Step 6)

**Assistant interpretation:** Continue with the next independent implementation task, validate it against real FAISS/Bleve behavior, document failures precisely, and commit only after the full retrieval smoke passes.

**Inferred user intent:** Make retrieval experiments comparable and inspectable rather than hiding different semantics behind a generic “hybrid” label.

### What I did

- Added `scripts/playground/verbs/lib/bleve-rag.js` as the reusable Bleve adapter.
- Centralized field mappings, batch embedding/indexing, stored citation fields, hit normalization, unit collapse, and search-mode dispatch.
- Implemented separate lexical and semantic searches for the explicit unit-level path.
- Implemented JavaScript RRF after per-component unit collapse.
- Preserved lexical and semantic ranks, raw scores, and representative chunk keys in each result’s `components` object.
- Retained Bleve-native chunk-level RRF as the explicitly named `native-rrf` comparison mode.
- Added configurable overfetch and RRF rank constant values.
- Added `vector-tests fusion-tests`, a synthetic golden test with duplicate chunks and asymmetric ranks.
- Changed vector storage from `bleve.memory()` to an explicit persistent Scorch path, ignored ticket-local smoke indexes under `playground/work/`, and made the smoke clean them up with a shell trap.
- Added a guard that treats zero semantic candidates from a nonempty vector index as a storage/configuration failure.
- Extended the vector smoke to execute both `unit-rrf` and `native-rrf` against real FAISS indexes.

### Why

- Chunk-level fusion can over-reward a unit that happens to produce many chunks; unit-level fusion compares the intended retrieval object.
- Component evidence makes ranking changes explainable and lets evaluation distinguish a lexical win from a semantic win.
- Overfetch must happen before unit collapse or repeated chunks can leave fewer than the requested number of units.
- Persistent Scorch storage is required for actual FAISS vector indexing in the current goja-bleve implementation.

### What worked

- The final unit-level smoke returned three unit-unique hits, three lexical candidates, and seven semantic candidates.
- Each fused hit retained both lexical and semantic component rank/score data when present.
- The pure fusion test proved duplicate chunks collapse before fusion and verified deterministic ordering.
- The native-RRF comparison path returned three unit-collapsed hits from the same seven-chunk corpus.
- Ticket-local indexes were removed when the smoke exited.

### What didn't work

- The first refactor run failed its synthetic assertion:

```text
Error: Error: RRF score did not reflect component ranks at assert (/vector_selftest.js:14:25(6))
```

  The fixture had accidentally assigned symmetric rank pairs: A had ranks 1 and 3 while B had ranks 3 and 1. Their reciprocal-rank sums were exactly equal. I inserted a fourth lexical candidate so B’s lexical rank became 4; the test now measures a real ordering difference.

- The same run reported `semantic: 0`. Adding the documented `.knnOperator("or")` was necessary but not sufficient. A direct semantic-only command still returned an empty list.
- Source inspection showed that goja-bleve’s KNN tests and vector jsverbs use `bleve.create(path)`, while `bleve.memory()` uses Bleve’s text-only in-memory index. Switching the adapter to an explicit persistent Scorch path produced seven semantic candidates and fixed the real vector path.

### What I learned

- `bleve.vectorSupport === true` describes the compiled binary; it does not guarantee that a particular storage backend created a vector-capable index.
- A hybrid result can look plausible when only its lexical leg is active. Component-count assertions are necessary to prove semantic retrieval actually ran.
- Keeping native and unit RRF side by side is useful: they produced a different ordering for the first two units on the fixture.

### What was tricky to build

- Raw lexical and cosine scores are incomparable, so the unit-level algorithm retains them for explanation but fuses only ranks.
- The representative chunk must be selected without discarding the other component’s evidence. The adapter chooses the representative from the better component rank and stores both component records.
- A persistent vector index requires lifecycle ownership. For this task the caller supplies a new path; activation/reopen semantics are deliberately deferred to the next task rather than hidden in the adapter.

### What warrants a second pair of eyes

- Review whether the representative chunk tie-break should prefer lexical, semantic, or the chunk closest to the final unit score.
- Review the default overfetch formula `max(limit * 4, 200)` for large corpora.
- Confirm that raw component scores should remain in the public result or move under an optional explanation flag.

### What should be done in the future

- Add filters and query-string/exact-term lexical variants.
- Add persistent reopen support after generation manifests own index creation.
- Add evaluation queries that demonstrate the practical difference between native and unit RRF.

### Code review instructions

- Review `scripts/playground/verbs/lib/bleve-rag.js`, especially `collapseByUnit`, `fuseUnitRrf`, and `search`.
- Review `scripts/playground/verbs/vector_selftest.js` for the golden rank fixture.
- Run `scripts/run-vector-playground-smoke.sh` on a FAISS-capable machine.
- Verify unit-RRF reports nonzero lexical and semantic component counts and native-RRF also returns hits.

### Technical details

The explicit unit path is:

```text
lexical chunk ranking  ── collapse by unit ──┐
                                             ├─ RRF by unit key ─ normalize hit
semantic chunk ranking ─ collapse by unit ──┘
```

The final smoke used rank constant 60, requested overfetch 20, bounded it to the seven indexed chunks, and returned three units.

**Commit (implementation):** `6f4750c` — `Implement explicit Bleve retrieval fusion`

## Step 8: Implement persistent manifests and generation activation

I implemented an AgentsView-style generation store around the reusable Bleve adapter. A generation is addressed by the first 16 hexadecimal characters of both its build-plan fingerprint and corpus fingerprint. Its manifest records the complete plan, counts, validation, and transition history; the `CURRENT` file is the single reader-visible activation pointer.

### Prompt Context

**User prompt (verbatim):** (see Step 6)

**Assistant interpretation:** Implement the next ticket task as an isolated lifecycle layer, prove reopen/reuse/retirement behavior across CLI processes, and retain the no-custom-Go constraint.

**Inferred user intent:** Make experiments durable and reproducible so an intern can compare chunking/retrieval variants without overwriting the last known-good index.

### What I did

- Enabled xgoja’s existing guarded host filesystem module with `config.allow: true` and the core `path` module in both generated host specs.
- Added `scripts/playground/verbs/lib/generations.js`.
- Added `transcript-rag-generation/v1` manifests with plan/corpus fingerprints, expected and indexed counts, validation, failure metadata, and transition history.
- Added atomic write-then-rename for manifests and the `CURRENT` pointer.
- Added deterministic generation IDs, idempotent active-generation reuse, and idempotent chunk upserts for interrupted `building`/`failed` generations.
- Split the Bleve adapter into `create`, `open`, and `indexChunks`, allowing an index to be reopened by another command process.
- Added dimension checks before opening an active generation.
- Added activation ordering: validate new index, mark it active, atomically switch `CURRENT`, then retire the previous generation.
- Added `generations build`, `search`, `status`, `verify-reuse`, and `verify-lifecycle` verbs.
- Added `run-generation-lifecycle-smoke.sh`, which creates all generated state under ignored `scripts/playground/work/` and removes it on exit.
- Avoided environment-variable reads; every path and algorithm setting is passed through jsverb fields or fixed test configuration.

### Why

- An index must never become reader-visible before its document count and fingerprint metadata validate.
- Immutable generation directories make rollback and A/B comparison possible without mutating the active index in place.
- A tiny atomic pointer gives readers a simple consistency model.
- Reusing an identical plan/corpus avoids unnecessary embedding work, while a changed chunk plan necessarily creates a different generation.

### What worked

- Generation A built seven chunks, validated seven indexed documents, transitioned `building -> active`, and was searchable from a subsequent CLI process.
- Rebuilding the identical plan/corpus returned `reused: true`, retained the same generation ID, and did not append a transition or reindex.
- Changing the chunk window from 120/18 to 90/12 produced a new plan fingerprint and an eight-chunk generation B.
- `CURRENT` switched to B and A transitioned to `retired` with the superseding generation ID in its reason.
- `verify-lifecycle` proved there were exactly two generations, one active, one retired, `CURRENT` named the active one, and both had equal expected/indexed counts.
- Manifests contain relative `index.bleve` paths rather than persisting the generation root, so the store can be moved as a directory.

### What didn't work

- No runtime or assertion failure occurred in this step. Both the initial lifecycle smoke and the strengthened reuse smoke passed.

### What I learned

- The existing xgoja host provider supplies all filesystem primitives needed for this lifecycle; custom Go still is not justified.
- Reopen is a stronger integration test than searching immediately after build because it verifies stored mapping and disk state, not only an in-memory wrapper.
- A deterministic generation ID makes exact rebuild reuse simple and makes hash collision/mismatch checks explicit.

### What was tricky to build

- Activation has three writes. The chosen ordering keeps readers on the old `CURRENT` until the new manifest is validated and marked active; retirement happens after the pointer switch so a crash cannot leave readers pointing at a retired generation.
- Resume must not duplicate logical documents. Stable chunk keys make batch indexing an idempotent upsert.
- Persisting an absolute root inside each manifest would break moved stores. Root is now supplied operationally and only relative index paths are persisted.

### What warrants a second pair of eyes

- The current implementation assumes one generation writer at a time; concurrent builders need an explicit lock/lease protocol.
- A corrupt partially written Scorch directory is marked failed but not deleted automatically. Review whether an operator command should quarantine it.
- Review whether the 16+16 hexadecimal generation ID is sufficiently collision-resistant for the expected number of experiments.

### What should be done in the future

- Add an explicit rollback command that atomically reactivates a validated retired generation.
- Add retention/pruning policy as an operator action, never as an implicit build side effect.
- Add progress checkpoints for very large embedding batches; current resume upserts the full deterministic chunk set.

### Code review instructions

- Review `scripts/playground/verbs/lib/generations.js` for write ordering and failure transitions.
- Review the `create/open/indexChunks` split in `scripts/playground/verbs/lib/bleve-rag.js`.
- Review `scripts/playground/verbs/generations.js` for the CLI-to-library boundary.
- Run `scripts/run-generation-lifecycle-smoke.sh` and verify both final checks report `status: pass`.

### Technical details

Store layout:

```text
<root>/
├── CURRENT
└── generations/
    ├── g-<plan>-<corpus>/
    │   ├── manifest.json
    │   └── index.bleve/
    └── g-<other-plan>-<corpus>/
        ├── manifest.json
        └── index.bleve/
```

The generated host’s `fs` capability is not path-sandboxed. The playground confines its own smoke paths by convention to the ignored ticket `work/` directory; a production wrapper should enforce an approved generation root.

**Commit (implementation):** `415972a` — `Implement persistent RAG generations`

## Step 9: Implement retrieval evaluation and experiment reports

I added a small, deterministic evaluation workbench around the active generation API. It reads versioned unit-level relevance judgments, executes the same query against explicitly named retrieval modes, computes per-query and aggregate metrics, and writes a fingerprinted JSON report that retains ranked hits, citations, and component evidence.

### Prompt Context

**User prompt (verbatim):** “Implement, task by task, keep a detailed diary as you work, commit at appropriate intervals.” Later, after diagnosis: “rename it. continue”

**Assistant interpretation:** Complete the next unchecked task as an isolated checkpoint, diagnose the partially written evaluation slice before committing it, preserve failures in this diary, and continue only after all earlier smoke suites still pass.

**Inferred user intent:** Turn retrieval choices into reproducible experiments so chunking and search variants can be compared with evidence instead of subjective inspection.

### What I did

- Added `scripts/playground/fixtures/evaluation.json`, a versioned two-query graded unit-judgment fixture.
- Added `scripts/playground/verbs/lib/evaluation.js` with dataset validation, DCG, precision@K, recall@K, hit rate@K, reciprocal rank, nDCG@K, and aggregate means.
- Added `scripts/playground/verbs/evaluation.js` with `rag-eval run` and `rag-eval verify-report` commands.
- Reopened the active generation for each evaluation run and reconstructed its deterministic embedder from the persisted plan.
- Executed `lexical`, `semantic`, `native-rrf`, and `unit-rrf` against identical queries and limits.
- Added `transcript-rag-evaluation-report/v1`, including dataset fingerprint, generation/plan/corpus identities, per-mode aggregates, per-query metrics, normalized hits, citations, and component ranks/scores.
- Added atomic JSON report writes.
- Added `scripts/playground/verbs/evaluation_selftest.js` with deterministic metric contracts and a miss case.
- Added `scripts/run-evaluation-smoke.sh` to build a real FAISS-enabled generation, run metric tests, produce a report, and assert its structural and retrieval invariants.
- Renamed the report destination field from `outputFile` to `reportFile`, exposed as `--report-file`, after diagnosing a framework flag collision.
- Re-ran the base, vector, generation-lifecycle, and evaluation smoke suites after the fix.

### Why

- A plan fingerprint says what was configured; evaluation judgments and metrics say whether a configuration helped on known information needs.
- Unit-level judgments match the AgentsView retrieval object and avoid scoring overlapping chunks as independent answers.
- Retaining the exact generation and dataset fingerprints makes a report attributable and comparable.
- Keeping native chunk-level RRF and explicit unit-level RRF as separate mode names prevents reports from treating different algorithms as equivalent.
- Per-query hits and component evidence are required to explain an aggregate change; a mean alone cannot reveal whether lexical or semantic retrieval supplied the relevant unit.

### What worked

- Exact metric tests passed for precision, recall, hit rate, reciprocal rank, graded nDCG, and a complete miss.
- All four modes evaluated two queries at K=3 without duplicate unit keys.
- The unit-level RRF smoke produced mean precision@3 `0.5`, mean recall@3 `0.75`, mean hit rate@3 `1.0`, MRR `1.0`, and mean nDCG@3 approximately `0.95866`.
- The report linked results to generation `g-ba56c8e79a23cf54-5f7f0e631d9bd4de` and dataset fingerprint `sha256:31d36bf2c9ecfb16ec7014d189a8da39e5d945f61b547afd93f1ce05c9c77ce1` in the deterministic smoke run.
- The report verifier asserted schema, four-mode coverage, query counts, unit uniqueness, minimum unit-RRF recall, and nonzero MRR.
- All three pre-existing regression smokes passed after evaluation was added.

### What didn't work

- The first end-to-end evaluation smoke failed before generation build with:

```text
Error: unknown flag: --chunk-size
```

  The `--chunk-size` field itself was valid. Generated help exposed only the new `rag-eval` parent and none of the existing jsverb packages, showing that command registration had stopped partway through.
- The cause was the new `outputFile` jsverb field. Camel-case conversion exposed it as `--output-file`, which collides with Glazed’s built-in output formatter flag. Command mounting retained a partial `rag-eval` parent, so the later symptom misleadingly appeared on the unrelated `generations build` command.
- Renaming the application field to `reportFile` / `--report-file` removed the collision. The next evaluation smoke and every regression smoke passed.

### What I learned

- A command-tree registration failure can surface as an “unknown flag” on a previously valid command; inspect the full generated help before assuming the leaf command’s field binding changed.
- Jsverb application fields must avoid Glazed framework flag names such as `output-file`.
- Evaluation assertions must prove semantic retrieval is actually participating. A plausible hybrid score can otherwise be generated by only the lexical leg.
- The deterministic hash embedder is appropriate for plumbing and schema contracts, but its metric values are not evidence of production semantic quality.

### What was tricky to build

- Evaluation needs to preserve both unit identity and representative chunk evidence. Judgments target `unitKey`, while reports retain `chunkKey`, citation, and component records for diagnosis.
- Precision@K deliberately divides by K even when a mode returns fewer hits; this is the conventional fixed-cutoff definition and penalizes short result lists.
- nDCG uses graded relevance while precision, recall, hit rate, and reciprocal rank use positive relevance as binary membership.
- Report generation has two output channels: Glazed formats the command result, while `--report-file` persists the reusable experiment artifact. Naming them distinctly is part of the API contract.

### What warrants a second pair of eyes

- Review whether future production datasets should count multiple relevant chunks within one unit or remain strictly unit-judged.
- Review the initial report thresholds; `recall >= 0.5` and nonzero MRR prove signal, not quality.
- Confirm whether reports should include elapsed time, index size, and embedding/query latency before the first larger experiment matrix.
- Review whether ties should receive deterministic ordinal ranks or average statistical ranks; current retrieval results already arrive in deterministic order.

### What should be done in the future

- Replace the smoke-only judgments with a curated, versioned corpus containing query families, negative cases, and adjudication notes.
- Add experiment-matrix execution across chunk sizes, overlaps, document strategies, embedders, and fusion constants.
- Add paired comparison output and explicit regression budgets rather than a single absolute smoke threshold.
- Add citation-validity and answer-grounding metrics when generation is introduced.

### Code review instructions

- Review `scripts/playground/verbs/lib/evaluation.js` for metric definitions and validation behavior.
- Review `scripts/playground/verbs/evaluation.js` for generation attribution, mode parsing, report persistence, and assertions.
- Review `scripts/playground/fixtures/evaluation.json` to confirm every relevance key refers to a stable unit in the sample trace.
- Run `scripts/run-evaluation-smoke.sh`; the final result must report `status: pass` and list all five verifier checks.
- Run the other three smoke scripts to ensure jsverb command registration and earlier pipeline behavior remain intact.

### Technical details

Evaluation flow:

```text
versioned judgments + active generation
                 │
                 ├─ query lexical ─────┐
                 ├─ query semantic ────┤
                 ├─ query native RRF ──┼─ score unit keys at K
                 └─ query unit RRF ────┘          │
                                                   ▼
                            fingerprinted report + automated assertions
```

Validation commands:

```bash
./scripts/run-evaluation-smoke.sh
./scripts/run-playground-smoke.sh
./scripts/run-vector-playground-smoke.sh
./scripts/run-generation-lifecycle-smoke.sh
```

**Commit (implementation):** `ff9258d` — `Implement transcript retrieval evaluation`

## Step 10: Reconcile the intern guide, validate docmgr metadata, and prepare delivery

I performed a final documentation audit against the implementation rather than treating the original design as automatically current. The most important drift was that the guide still described stable identities, persistent Bleve search, generation activation, and evaluation as future phases. I rewrote those sections to separate the tested baseline from the production work that remains.

### Prompt Context

**User prompt (verbatim):** “rename it. continue”

**Assistant interpretation:** Continue beyond the evaluation fix through every remaining ticket task: regression validation, checkpoint commit, intern documentation, file relations, strict docmgr validation, final ticket lifecycle, and reMarkable delivery.

**Inferred user intent:** Leave a finished, reviewable, reproducible artifact rather than a working code slice surrounded by stale scaffolding.

### What I did

- Added a prominent implementation checkpoint to the design guide.
- Reconciled the gap analysis, package tree, unit/chunk interfaces, actual command examples, manifest schema, four retrieval modes, phase statuses, decisions, risks, open questions, and reference map.
- Replaced aspirational DSL examples with runnable ticket APIs and commands, while labeling the broader fluent contract as a future public target.
- Replaced the generic ticket README with prerequisites, architecture, four smoke commands, command groups, persistent workflow, and source map.
- Filled the index overview, key links, status, structure, summary, purpose, and usage metadata.
- Rebuilt the changelog from all implementation commits and recorded the validated architectural decisions.
- Added annotated `RelatedFiles` relations from the index/design to the four core libraries and from this diary to all four smoke suites.
- Ran strict frontmatter validation, the ticket relation graph, and `docmgr doctor` with warnings treated as failures.
- Dry-ran the exact five-document reMarkable bundle and generated the real PDF locally with the editor layout.

### What worked

- `docmgr doctor --ticket TRANSCRIPT-RAG-PLAYGROUND --details --stale-after 30 --fail-on warning` reported all checks passed.
- The relation graph resolved eight ticket-local implementation/test files with explanatory edge notes.
- `remarquee upload bundle --dry-run` accepted the ordered bundle and destination.
- `remarquee upload bundle --pdf-only` produced a valid 124-page letter-size PDF through Pandoc/XeLaTeX.
- The documentation checkpoint committed cleanly as `4e6aad9` (`Complete transcript RAG intern documentation`).

### What didn't work

- The first strict doctor run failed after relations were added. Each `RelatedFiles` item had a path but no `Note`, producing three `missing_related_file_note` warnings.
- I converted every plain relation into a `{Path, Note}` mapping. The next strict run passed without weakening `--fail-on warning`.

### What I learned

- Structural validity alone does not make a ticket useful: the original doctor run passed even while the index and README were boilerplate and the design’s implementation status was stale.
- Annotated relations are substantially more useful than bare paths because the ticket graph becomes an architectural map rather than a file inventory.
- The delivery PDF is long because it intentionally includes the detailed diary. The design remains the primary intern guide; the diary is evidence and troubleshooting history.
- The reMarkable upload must be the final external action. Editing this diary after upload would immediately make the remote bundle stale.

### Final validation and delivery commands

```bash
docmgr doctor \
  --ticket TRANSCRIPT-RAG-PLAYGROUND \
  --details \
  --stale-after 30 \
  --fail-on warning

remarquee upload bundle \
  index.md \
  design-doc/01-agentsview-rag-analysis-and-javascript-playground-design.md \
  reference/01-investigation-diary.md \
  tasks.md \
  changelog.md \
  --name "TRANSCRIPT-RAG-PLAYGROUND AgentsView JavaScript RAG Guide" \
  --remote-dir "/ai/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND" \
  --toc-depth 2 \
  --layout editor \
  --non-interactive

remarquee cloud ls \
  "/ai/2026/07/09/TRANSCRIPT-RAG-PLAYGROUND" \
  --long \
  --non-interactive
```

The actual upload is intentionally executed after this final local state is committed. No document content is changed afterward; the upload and remote verification result belong in the final handoff so the delivered bundle remains byte-current.

## Step 11: Audit the sibling app and make real Ollama embeddings the persistent default

I compared this playground with the sibling `../2026-07-09--transcript-rag` application, then implemented the three follow-up tasks: add a self-contained Ollama profile, expose it through `--embed-profile`, and make build, search, and evaluation use one persisted embedding identity.

### Prompt context

**User prompts (verbatim):** “so do we have a real app i can test this with?”, “look at @../2026-07-09--transcript-rag and check how it does embedding and what JS it uses and all”, and “ok, 1 . 2. 3”

**Assistant interpretation:** Inspect the sibling implementation as evidence, preserve the stronger lifecycle/search/evaluation pieces in this ticket, then implement the three recommended embedding-profile changes as separate checkpoints with a live application test.

**Inferred user intent:** The playground must stop being merely a deterministic vector plumbing demo. It should be a real testable JavaScript application using local semantic embeddings, while remaining reproducible and safe against model/profile mismatches.

### Sibling application findings

The sibling application is a real xgoja CLI. Its JavaScript is split into:

- `../2026-07-09--transcript-rag/scripts/config.js` for constants and paths;
- `scripts/units.js` and `scripts/chunks.js` for representation;
- `scripts/db.js` for SQLite storage;
- `scripts/build-index.js` for Geppetto/Ollama embedding and vector persistence;
- `scripts/search.js` for brute-force cosine search;
- `scripts/ask.js` for Gemma 3 answer generation;
- `bin/rag` for the shell-facing command wrapper.

Its build path resolves the Geppetto profile `ollama-nomic-embedding`, calls the JavaScript embedding API, writes 768-dimensional `nomic-embed-text` vectors as SQLite BLOBs, and searches by loading vectors and computing cosine similarity in JavaScript. This proved that the same local Geppetto/Ollama route was viable here.

The comparison also exposed boundaries that should not be copied:

- the profile came from `~/.config/pinocchio/profiles.yaml`, so a fresh checkout was not self-contained;
- the stored rows did not guard profile/model/dimension compatibility on reopen;
- changed or deleted source chunks were not reconciled, so stale vectors could survive;
- vector search was a full JavaScript scan rather than the ticket's persistent Scorch/FAISS path;
- an untracked Bleve experiment only proved lexical overlap and did not assert a pure-vector result;
- declared Geppetto cache fields were not effective runtime caching fields in the inspected configuration path.

I therefore reused the embedding-profile idea but retained this ticket's immutable generation manifests, Scorch/FAISS index, explicit unit-level fusion, and evaluation reports.

### What I changed

1. Added `ollama-nomic-embedding` to `scripts/playground/profiles.yaml`. It targets `http://127.0.0.1:11434`, uses `nomic-embed-text`, and declares 768 dimensions. The generated xgoja hosts load this ticket-local registry and select that profile by default.
2. Added `--embed-profile` to `playground generations build`. Its default is `ollama-nomic-embedding`; `deterministic-hash-smoke-only` is a deliberately conspicuous special profile used only by offline scripts.
3. Added `scripts/playground/verbs/lib/embedder-profiles.js`. It resolves Geppetto settings at build time and wraps every embedder with a serializable identity:

```json
{
  "provider": "geppetto",
  "profile": "ollama-nomic-embedding",
  "name": "nomic-embed-text",
  "dimensions": 768
}
```

4. Stored that identity in the canonical build plan and therefore in the immutable generation manifest and plan fingerprint.
5. Changed generation search and evaluation to call `fromSpec(manifest.plan.embedder)`. Reopen resolves the stored profile and compares provider, profile, model name, and dimensions before touching the index.
6. Added the embedder identity to evaluation reports so a result can be attributed without opening the generation directory separately.
7. Kept offline lifecycle and evaluation suites deterministic by passing `--embed-profile deterministic-hash-smoke-only` explicitly.
8. Added `scripts/run-live-ollama-smoke.sh`, which verifies the installed model, builds the generated vector host, performs a default-profile generation build, asserts manifest identity, tampers with the stored dimensions to prove drift rejection, restores the manifest, runs semantic and unit-RRF searches, evaluates all four modes, checks report attribution, and verifies the saved report.

### Runtime flow

```text
generation build --embed-profile P
              │
              ▼
Geppetto registry resolves P ──► model/provider/dimensions
              │
              ├─► embed chunks ─► Scorch/FAISS index
              │
              └─► canonical plan ─► manifest + plan fingerprint

search / evaluation
       │
       ▼
read active manifest ─► resolve stored P ─► compare all identity fields
                                                │
                              mismatch ─────────┴─► stop
                              match ──────────────► embed query and search
```

This asymmetry is intentional: the build command chooses a profile, while readers inherit it. Allowing a reader-side override would make it easy to compare vectors from incompatible spaces.

### What worked

- The ticket-local profile resolved without sending an embedding request and reported `nomic-embed-text` with 768 dimensions.
- `ollama list` confirmed `nomic-embed-text:latest` was installed.
- The live smoke built a seven-chunk persistent generation with the default profile, reopened it for two query modes, and produced a four-mode evaluation report.
- The live unit-RRF evaluation returned mean precision@3 near `0.6667`, recall `1.0`, hit rate `1.0`, MRR `1.0`, and nDCG `1.0` on the tiny plumbing fixture. These numbers prove end-to-end semantic participation, not general retrieval quality.
- The base, vector, lifecycle, and evaluation offline suites still passed. Their manifests now state `provider: deterministic` and `profile: deterministic-hash-smoke-only`, making fixture use visible rather than implicit.
- No custom Go code was required.

### What did not work

The first generated-host regression failed with a misleading error:

```text
Error: unknown flag: --chunk-size
```

I had used `default: embedderProfiles.DEFAULT_PROFILE` in jsverb metadata. The jsverb scanner accepts literal metadata values, not a JavaScript `member_expression`; command registration stopped before the generation leaf was complete. Replacing the default with the literal string `"ollama-nomic-embedding"` restored the command tree. The runtime constant remains useful inside ordinary JavaScript, but scanner-readable metadata must remain static.

Later, I invoked `./scripts/run-vector-playground-smoke.sh` from the repository root and received:

```text
zsh:1: no such file or directory: ./scripts/run-vector-playground-smoke.sh
```

All ticket experiments intentionally live under the ticket's `scripts/` directory. Running the same command from the ticket directory passed. This was an invocation-path error, not a missing test.

### What I learned

- “Use a real model” is incomplete unless the model identity is part of the generation contract and checked on every reopen.
- A profile slug is operationally convenient, but the manifest must also preserve the resolved provider, model name, and vector dimensions. A future provider artifact digest/version would make the identity stronger still.
- Offline fixtures should be explicit profile choices. Hiding a hash embedder behind the application default makes a demo look more semantically meaningful than it is.
- Generated jsverb metadata is a restricted static language even though the verb implementation is JavaScript; use literals in metadata declarations.
- The sibling's simple SQLite/cosine implementation is valuable as a legible reference, while this ticket's generation lifecycle and Scorch search are the safer base for repeated experiments.

### Review instructions

- Review `scripts/playground/profiles.yaml` for endpoint, model, and dimension truth.
- Review `scripts/playground/verbs/lib/embedder-profiles.js` for identity wrapping and strict `fromSpec` comparison.
- Review `scripts/playground/verbs/generations.js` to confirm only build accepts `--embed-profile` and readers use the active manifest.
- Review `scripts/playground/verbs/evaluation.js` to confirm reports include the persisted identity.
- Run the four offline smoke scripts, then run `./scripts/run-live-ollama-smoke.sh` with Ollama available.
- Inspect the active `manifest.json` and evaluation report; both must identify `geppetto`, `ollama-nomic-embedding`, `nomic-embed-text`, and 768 dimensions.

### Commits

- `c2b70e7` — `Add self-contained Ollama embedding profile`
- `7474f7a` — `Use persisted Geppetto embedding profiles`
- `bd27ad7` — `Test embedding identity drift rejection`
