# AgentsView-inspired JavaScript transcript RAG playground

This ticket contains an executable, JavaScript-first transcript retrieval playground plus the intern-facing design that explains it. It composes existing xgoja providers for go-minitrace, Geppetto, and goja-bleve; no custom Go code was added.

Start with the [design and implementation guide](./design-doc/01-agentsview-rag-analysis-and-javascript-playground-design.md). Use the [investigation diary](./reference/01-investigation-diary.md) when reproducing a decision or diagnosing a failed experiment.

## What is implemented

```text
minitrace turns
  → user / assistant-run units
  → overlapping rune chunks + citations
  → profile-selected embeddings (Ollama nomic by default)
  → persistent Bleve text + FAISS vectors
  → lexical | semantic | native-rrf | unit-rrf
  → active generation manifest
  → graded retrieval evaluation report
```

Persistent builds default to the ticket-local `ollama-nomic-embedding` Geppetto profile (`nomic-embed-text`, 768 dimensions). Each generation manifest persists the profile, provider, model, and dimensions; search and evaluation reopen that exact profile and reject identity drift. The deterministic hash embedder is available only as the explicit `deterministic-hash-smoke-only` profile for repeatable offline contract tests.

## Prerequisites

- `xgoja` on `PATH`.
- Local checkouts at the paths declared in `scripts/playground/xgoja*.yaml`:
  - `/home/manuel/code/wesen/go-go-golems/go-go-goja`
  - `/home/manuel/code/wesen/go-go-golems/go-minitrace`
  - `/home/manuel/code/wesen/go-go-golems/geppetto`
  - `/home/manuel/code/wesen/go-go-golems/goja-bleve`
- For vector, generation, and evaluation suites: CGO plus FAISS libraries under `/usr/local/lib` (`libfaiss.so` and `libfaiss_c.so`).
- For the live semantic suite: Ollama running locally with `nomic-embed-text` installed (`ollama pull nomic-embed-text`).

The smoke scripts generate binaries under ignored `scripts/playground/dist/` and temporary indexes/reports under ignored `scripts/playground/work/`.

## Run the complete validation suite

From this ticket directory:

```bash
./scripts/run-playground-smoke.sh
./scripts/run-vector-playground-smoke.sh
./scripts/run-generation-lifecycle-smoke.sh
./scripts/run-evaluation-smoke.sh
```

The four commands above are offline and select the deterministic smoke profile explicitly where persistence is involved. To exercise the real default embedding path, run:

```bash
./scripts/run-live-ollama-smoke.sh
```

The suites validate, respectively:

- canonical plans, fingerprints, diagnostics, offsets, citations, and pluggable strategies;
- real Scorch/FAISS vector indexing plus native and unit-level RRF;
- persistent reopen, identical-build reuse, activation, and retirement;
- exact metric contracts and a four-mode fingerprinted evaluation report.
- live Geppetto profile resolution, Ollama embeddings, persisted identity, semantic/unit-RRF search, and four-mode evaluation.

## Command groups

The generated hosts mount JavaScript verbs below `playground`:

- `rag`: inspect a minitrace file, run the in-memory pipeline, and inspect a Geppetto embedding model.
- `rag-tests`: run stable contract tests.
- `vector`: build/query a disposable persistent Bleve vector index.
- `vector-tests`: run deterministic unit-fusion tests.
- `generations`: build, search, list, and verify persistent generations.
- `evaluation-tests`: run exact retrieval-metric tests.
- `rag-eval`: evaluate an active generation and verify a saved report.

After a vector host has been built, inspect the runtime truth with:

```bash
scripts/playground/dist/transcript-rag-playground-vectors help playground --all
```

Example persistent workflow:

```bash
BIN=scripts/playground/dist/transcript-rag-playground-vectors
FIXTURE=scripts/playground/fixtures/sample.minitrace.json
STORE=scripts/playground/work/example-generation

"$BIN" playground generations build "$FIXTURE" "$STORE" \
  --chunk-size 120 --chunk-overlap 18 \
  --embed-profile ollama-nomic-embedding \
  --output json

"$BIN" playground generations search "$STORE" "semantic retrieval" \
  --mode unit-rrf --limit 3 --overfetch 20 --output json

"$BIN" playground rag-eval run \
  scripts/playground/fixtures/evaluation.json "$STORE" \
  --modes lexical,semantic,native-rrf,unit-rrf \
  --limit 3 \
  --report-file scripts/playground/work/evaluation-report.json \
  --output json
```

`--embed-profile` is a build-time choice. Search and evaluation intentionally have no embedding-profile override: they resolve the identity stored in the active generation manifest, preventing an index built with one model from being queried with another.

`--report-file` belongs to the evaluation command. `--output` selects Glazed terminal formatting; `--output-file` is reserved by Glazed and must not be reused as a jsverb application field.

## Source map

- `scripts/playground/verbs/lib/rag.js` — pipeline builder, transcript units, chunking, identities, diagnostics, and in-memory test search.
- `scripts/playground/verbs/lib/bleve-rag.js` — persistent mapping and four retrieval modes.
- `scripts/playground/verbs/lib/generations.js` — manifests and active-generation lifecycle.
- `scripts/playground/verbs/lib/evaluation.js` — judgments and metrics.
- `scripts/playground/verbs/lib/embedder-profiles.js` — build-time profile selection and reopen-time identity validation.
- `scripts/playground/profiles.yaml` — self-contained local Ollama profile registry.
- `scripts/playground/fixtures/` — offline minitrace and smoke-only relevance judgments.
- `scripts/capture-cli-help.sh` — reproducible capture of the requested CLI/API help surfaces.

See [tasks.md](./tasks.md) for completion state and [changelog.md](./changelog.md) for implementation checkpoints.
