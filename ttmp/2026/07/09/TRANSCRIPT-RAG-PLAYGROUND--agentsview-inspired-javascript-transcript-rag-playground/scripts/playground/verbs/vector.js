const bleve = require("bleve");
const rag = require("./lib/rag");
const bleveRag = require("./lib/bleve-rag");

function vectorSearch(file, query, chunkSize, chunkOverlap, limit, mode, overfetch, rankConstant, indexPath) {
  if (!bleve.vectorSupport) {
    throw new Error("vector-search requires an xgoja binary built with the vectors tag and FAISS");
  }
  const snapshot = rag.pipeline()
    .source(rag.sources.minitraceFile(file))
    .documents(rag.documents.agentsViewRuns())
    .chunker(rag.chunkers.runes({ size: chunkSize, overlap: chunkOverlap }))
    .inspect();
  const embedder = rag.embedders.hash({ dimensions: 64 });
  const index = bleveRag.create({ chunks: snapshot.chunks, embedder, path: indexPath });
  try {
    return {
      vectorSupport: bleve.vectorSupport,
      planFingerprint: snapshot.plan.fingerprint,
      corpusFingerprint: snapshot.corpusFingerprint,
      embedder: embedder.model(),
      index: index.describe(),
      search: index.search(query, { limit, mode, overfetch, rankConstant }),
    };
  } finally {
    index.close();
  }
}

__verb__("vectorSearch", {
  name: "vector-search",
  short: "Run lexical, semantic, native-RRF, or explicit unit-RRF transcript retrieval",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    query: { argument: true, help: "Search query" },
    chunkSize: { type: "int", default: 120, help: "Maximum runes per chunk" },
    chunkOverlap: { type: "int", default: 18, help: "Overlapping runes between chunks" },
    limit: { type: "int", default: 3, help: "Maximum unit-collapsed hits" },
    mode: { default: "unit-rrf", help: "lexical, semantic, native-rrf, or unit-rrf" },
    overfetch: { type: "int", default: 200, help: "Per-component candidate window before unit collapse" },
    rankConstant: { type: "int", default: 60, help: "Reciprocal-rank-fusion constant" },
    indexPath: { help: "New persistent Bleve index path (must not already exist)" },
  },
});
