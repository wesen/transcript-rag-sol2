const rag = require("./lib/rag");
const embedderProfiles = require("./lib/embedder-profiles");
const generations = require("./lib/generations");

__package__({
  name: "generations",
  short: "Build, activate, inspect, and query persistent transcript RAG generations",
});

function compileSnapshot(file, chunkSize, chunkOverlap) {
  return rag.pipeline()
    .source(rag.sources.minitraceFile(file))
    .documents(rag.documents.agentsViewRuns())
    .chunker(rag.chunkers.runes({ size: chunkSize, overlap: chunkOverlap }))
    .inspect();
}

function buildPlan(snapshot, embedder) {
  const input = {
    schema: "transcript-rag-build-plan/v1",
    transcript: snapshot.plan,
    embedder: embedder.model(),
    index: { name: "bleve-transcript-v1", storage: "scorch", metric: "cosine" },
  };
  return { ...input, fingerprint: rag.utilities.fingerprint(input) };
}

function generationBuild(file, root, chunkSize, chunkOverlap, embedProfile) {
  const snapshot = compileSnapshot(file, chunkSize, chunkOverlap);
  const embedder = embedderProfiles.create(embedProfile);
  return generations.build({
    root,
    plan: buildPlan(snapshot, embedder),
    corpusFingerprint: snapshot.corpusFingerprint,
    rowCount: snapshot.rowCount,
    unitCount: snapshot.unitCount,
    chunks: snapshot.chunks,
    embedder,
  });
}

__verb__("generationBuild", {
  name: "build",
  short: "Build or resume a fingerprinted generation and atomically activate it",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    root: { argument: true, help: "Generation store root" },
    chunkSize: { type: "int", default: 120, help: "Maximum runes per chunk" },
    chunkOverlap: { type: "int", default: 18, help: "Overlapping runes between chunks" },
    embedProfile: {
      default: "ollama-nomic-embedding",
      help: "Geppetto embedding profile slug; deterministic-hash-smoke-only is reserved for offline tests",
    },
  },
});

function generationSearch(root, query, limit, mode, overfetch, rankConstant) {
  const manifest = generations.activeManifest(root);
  const embedder = embedderProfiles.fromSpec(manifest.plan.embedder);
  const active = generations.openActive({ root, embedder });
  try {
    return {
      generationId: active.manifest.generationId,
      planFingerprint: active.manifest.planFingerprint,
      corpusFingerprint: active.manifest.corpusFingerprint,
      result: active.index.search(query, { limit, mode, overfetch, rankConstant }),
    };
  } finally {
    active.index.close();
  }
}

__verb__("generationSearch", {
  name: "search",
  short: "Open CURRENT and search the active persistent generation",
  fields: {
    root: { argument: true, help: "Generation store root" },
    query: { argument: true, help: "Search query" },
    limit: { type: "int", default: 3, help: "Maximum unit results" },
    mode: { default: "unit-rrf", help: "lexical, semantic, native-rrf, or unit-rrf" },
    overfetch: { type: "int", default: 200, help: "Per-component candidate window" },
    rankConstant: { type: "int", default: 60, help: "RRF rank constant" },
  },
});

function generationStatus(root) {
  return generations.list(root);
}

__verb__("generationStatus", {
  name: "status",
  short: "List generation manifests and the atomic CURRENT pointer",
  fields: { root: { argument: true, help: "Generation store root" } },
});

function verifyLifecycle(root) {
  const status = generations.list(root);
  const active = status.generations.filter(item => item.status === "active");
  const retired = status.generations.filter(item => item.status === "retired");
  if (status.generations.length !== 2) throw new Error(`expected two generations, got ${status.generations.length}`);
  if (active.length !== 1) throw new Error(`expected one active generation, got ${active.length}`);
  if (retired.length !== 1) throw new Error(`expected one retired generation, got ${retired.length}`);
  if (active[0].generationId !== status.currentGenerationId) throw new Error("CURRENT does not name the active generation");
  for (const item of status.generations) {
    if (!item.validation?.valid) throw new Error(`${item.generationId} lacks successful validation`);
    if (item.counts.chunks !== item.counts.indexedChunks) throw new Error(`${item.generationId} count mismatch`);
  }
  return {
    status: "pass",
    currentGenerationId: status.currentGenerationId,
    activeGenerationId: active[0].generationId,
    retiredGenerationId: retired[0].generationId,
    checks: ["one-active", "one-retired", "current-is-active", "all-counts-validated"],
  };
}

__verb__("verifyLifecycle", {
  name: "verify-lifecycle",
  short: "Assert the two-generation activation/retirement smoke invariants",
  fields: { root: { argument: true, help: "Generation store root" } },
});

function verifyReuse(root) {
  const status = generations.list(root);
  if (status.generations.length !== 1) throw new Error(`expected one reused generation, got ${status.generations.length}`);
  const generation = status.generations[0];
  if (generation.status !== "active") throw new Error(`reused generation has status ${generation.status}`);
  if (generation.generationId !== status.currentGenerationId) throw new Error("reused generation is not CURRENT");
  if (generation.transitions.length !== 2) {
    throw new Error(`reuse unexpectedly added transitions; expected 2, got ${generation.transitions.length}`);
  }
  return {
    status: "pass",
    generationId: generation.generationId,
    checks: ["same-generation-id", "no-reindex-transition", "current-remains-active"],
  };
}

__verb__("verifyReuse", {
  name: "verify-reuse",
  short: "Assert rebuilding an identical plan/corpus reused the active generation",
  fields: { root: { argument: true, help: "Generation store root" } },
});
