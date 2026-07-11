const rag = require("./lib/rag");

__package__({
  name: "rag",
  short: "Explore transcript document, chunking, embedding, and search primitives",
});

function inspect(file, maxRunes, overlapSpans) {
  const snapshot = rag.experiment()
    .source(rag.sources.minitraceFile(file))
    .units(rag.units.agentsViewRuns())
    .chunks(rag.chunks.gojaTextRecursive({ maxRunes, overlapSpans }))
    .representations(rag.representations.compose(
      rag.representations.raw(),
      rag.representations.generated(rag.representations.fixtureSummarizer({ questionCount: 2 })),
    ))
    .inspect();
  return {
    source: snapshot.source,
    plan: snapshot.plan,
    diagnostics: snapshot.diagnostics,
    corpusFingerprint: snapshot.corpusFingerprint,
    unitStrategy: snapshot.unitStrategy,
    chunkStrategy: snapshot.chunkStrategy,
    representationStrategy: snapshot.representationStrategy,
    rowCount: snapshot.rowCount,
    unitCount: snapshot.unitCount,
    chunkCount: snapshot.chunkCount,
    representationCount: snapshot.representationCount,
    representationCounts: snapshot.representations.reduce((counts, item) => {
      counts[item.kind] = (counts[item.kind] || 0) + 1;
      return counts;
    }, {}),
    units: snapshot.units.map(unit => ({
      key: unit.key,
      kind: unit.kind,
      ordinalStart: unit.ordinalStart,
      ordinalEnd: unit.ordinalEnd,
      members: unit.members,
      runes: unit.runeLength,
      bytes: unit.byteLength,
      contentHash: unit.contentHash,
    })),
  };
}

__verb__("inspect", {
  name: "inspect",
  short: "Group minitrace turns into AgentsView-style units and chunks",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    maxRunes: { type: "int", default: 120, help: "Maximum runes per source-preserving chunk" },
    overlapSpans: { type: "int", default: 1, help: "Complete goja-text spans overlapped between chunks" },
  },
});

function search(file, query, maxRunes, overlapSpans, limit) {
  const experiment = rag.experiment()
    .source(rag.sources.minitraceFile(file))
    .units(rag.units.agentsViewRuns())
    .chunks(rag.chunks.gojaTextRecursive({ maxRunes, overlapSpans }))
    .representations(rag.representations.compose(
      rag.representations.raw(),
      rag.representations.generated(rag.representations.fixtureSummarizer({ questionCount: 2 })),
    ))
    .embedding(rag.embeddings.hash({ dimensions: 64 }))
    .storage(rag.storage.memory())
    .retrieval(rag.retrieval.parentRrf({
      channels: ["raw.vector", "summary.vector", "question.vector"],
      collapse: "chunk",
    }))
    .build();
  return {
    plan: experiment.inspect(),
    warning: "The deterministic hash embedder validates composition only; it is not a semantic model.",
    hits: experiment.search(query, { limit }).map(hit => ({
      parentChunkKey: hit.parentChunkKey,
      parentUnitKey: hit.parentUnitKey,
      score: hit.score,
      components: hit.components,
      evidence: hit.evidence,
    })),
  };
}

__verb__("search", {
  name: "search",
  short: "Run an offline end-to-end composition smoke with an in-memory index",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    query: { argument: true, help: "Search query" },
    maxRunes: { type: "int", default: 120, help: "Maximum runes per source-preserving chunk" },
    overlapSpans: { type: "int", default: 1, help: "Complete goja-text spans overlapped between chunks" },
    limit: { type: "int", default: 3, help: "Maximum hits" },
  },
});

function embeddingModel() {
  const gp = require("geppetto");
  const settings = gp.inferenceProfiles.resolve();
  const embedder = rag.embeddings.geppetto(settings);
  return {
    model: embedder.model(),
    hasEmbed: typeof embedder.embed === "function",
    hasEmbedBatch: typeof embedder.embedBatch === "function",
    note: "No embedding request was sent.",
  };
}

__verb__("embeddingModel", {
  name: "embedding-model",
  short: "Resolve a Geppetto embedding profile and inspect the provider without network I/O",
});

function summarize(file, maxRunes, overlapSpans, summaryProfile, cacheRoot, questionCount) {
  const summarizer = rag.representations.cachedSummarizer(
    rag.representations.geppettoSummarizer({ profile: summaryProfile, questionCount, timeoutMs: 120000 }),
    { root: cacheRoot },
  );
  const snapshot = rag.experiment()
    .source(rag.sources.minitraceFile(file))
    .units(rag.units.agentsViewRuns())
    .chunks(rag.chunks.gojaTextRecursive({ maxRunes, overlapSpans }))
    .representations(rag.representations.compose(
      rag.representations.raw(),
      rag.representations.generated(summarizer),
    ))
    .inspect();
  return {
    plan: snapshot.plan,
    corpusFingerprint: snapshot.corpusFingerprint,
    chunkCount: snapshot.chunkCount,
    representationCount: snapshot.representationCount,
    cache: summarizer.stats(),
    generated: snapshot.representations
      .filter(item => item.kind !== "raw")
      .map(item => ({
        key: item.key,
        parentChunkKey: item.parentChunkKey,
        kind: item.kind,
        text: item.text,
        generator: item.generator,
      })),
  };
}

__verb__("summarize", {
  name: "summarize",
  short: "Generate cached structured summaries and synthetic questions through Geppetto",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    maxRunes: { type: "int", default: 1200, help: "Maximum runes per source-preserving chunk" },
    overlapSpans: { type: "int", default: 0, help: "Complete goja-text spans overlapped between chunks" },
    summaryProfile: { default: "ollama-summary-qwen3-4b", help: "Geppetto chat inference profile used for summaries" },
    cacheRoot: { default: "work/summary-cache", help: "Content-addressed representation cache directory" },
    questionCount: { type: "int", default: 4, help: "Questions requested per source chunk" },
  },
});
