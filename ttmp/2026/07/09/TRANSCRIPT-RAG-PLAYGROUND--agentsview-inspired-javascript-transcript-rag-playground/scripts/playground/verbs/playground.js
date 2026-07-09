const rag = require("./lib/rag");

__package__({
  name: "rag",
  short: "Explore transcript document, chunking, embedding, and search primitives",
});

function inspect(file, chunkSize, chunkOverlap) {
  const snapshot = rag.pipeline()
    .source(rag.sources.minitraceFile(file))
    .documents(rag.documents.agentsViewRuns())
    .chunker(rag.chunkers.runes({ size: chunkSize, overlap: chunkOverlap }))
    .inspect();
  return {
    source: snapshot.source,
    plan: snapshot.plan,
    diagnostics: snapshot.diagnostics,
    corpusFingerprint: snapshot.corpusFingerprint,
    documentStrategy: snapshot.documentStrategy,
    chunker: snapshot.chunker,
    rowCount: snapshot.rowCount,
    unitCount: snapshot.unitCount,
    chunkCount: snapshot.chunkCount,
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
    chunkSize: { type: "int", default: 120, help: "Maximum runes per chunk" },
    chunkOverlap: { type: "int", default: 18, help: "Overlapping runes between chunks" },
  },
});

function search(file, query, chunkSize, chunkOverlap, limit) {
  const pipeline = rag.pipeline()
    .source(rag.sources.minitraceFile(file))
    .documents(rag.documents.agentsViewRuns())
    .chunker(rag.chunkers.runes({ size: chunkSize, overlap: chunkOverlap }))
    .embedder(rag.embedders.hash({ dimensions: 64 }))
    .index(rag.indexes.memory())
    .build();
  return {
    plan: pipeline.inspect(),
    warning: "The deterministic hash embedder validates composition only; it is not a semantic model.",
    hits: pipeline.search(query, { limit }).map(hit => ({
      key: hit.key,
      unitKey: hit.unitKey,
      score: hit.score,
      ordinalStart: hit.ordinalStart,
      ordinalEnd: hit.ordinalEnd,
      content: hit.content,
    })),
  };
}

__verb__("search", {
  name: "search",
  short: "Run an offline end-to-end composition smoke with an in-memory index",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    query: { argument: true, help: "Search query" },
    chunkSize: { type: "int", default: 120, help: "Maximum runes per chunk" },
    chunkOverlap: { type: "int", default: 18, help: "Overlapping runes between chunks" },
    limit: { type: "int", default: 3, help: "Maximum hits" },
  },
});

function embeddingModel() {
  const gp = require("geppetto");
  const settings = gp.inferenceProfiles.resolve();
  const embedder = rag.embedders.geppetto(settings);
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
