const bleve = require("bleve");
const rag = require("./lib/rag");
const bleveRag = require("./lib/bleve-rag");

function parseChannels(value) {
  const channels = String(value || "").split(",").map(item => item.trim()).filter(Boolean);
  if (channels.length === 0) throw new Error("channels requires at least one comma-separated channel");
  return channels;
}

function vectorSearch(file, query, maxRunes, overlapSpans, limit, channels, overfetch, rankConstant, collapse, indexPath) {
  if (!bleve.vectorSupport) {
    throw new Error("vector-search requires an xgoja binary built with the vectors tag and FAISS");
  }
  const snapshot = rag.experiment()
    .source(rag.sources.minitraceFile(file))
    .units(rag.units.agentsViewRuns())
    .chunks(rag.chunks.gojaTextRecursive({ maxRunes, overlapSpans }))
    .representations(rag.representations.compose(
      rag.representations.raw(),
      rag.representations.generated(rag.representations.fixtureSummarizer({ questionCount: 2 })),
    ))
    .inspect();
  const embedder = rag.embeddings.hash({ dimensions: 64 });
  const index = bleveRag.create({
    path: indexPath,
    chunks: snapshot.chunks,
    representations: snapshot.representations,
    embedder,
  });
  try {
    return {
      vectorSupport: bleve.vectorSupport,
      planFingerprint: snapshot.plan.fingerprint,
      corpusFingerprint: snapshot.corpusFingerprint,
      representationCounts: snapshot.representations.reduce((counts, item) => {
        counts[item.kind] = (counts[item.kind] || 0) + 1;
        return counts;
      }, {}),
      embedder: embedder.model(),
      index: index.describe(),
      retrieval: index.retrieve(query, {
        channels: parseChannels(channels),
        limit,
        overfetch,
        rankConstant,
        collapse,
      }),
    };
  } finally {
    index.close();
  }
}

__verb__("vectorSearch", {
  name: "vector-search",
  short: "Run persistent multi-representation lexical/vector retrieval with parent RRF",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    query: { argument: true, help: "Search query" },
    maxRunes: { type: "int", default: 120, help: "Maximum runes per source-preserving chunk" },
    overlapSpans: { type: "int", default: 1, help: "Complete goja-text spans overlapped between chunks" },
    limit: { type: "int", default: 3, help: "Maximum hydrated parent hits" },
    channels: { default: "raw.lexical,raw.vector,summary.vector,question.vector", help: "Comma-separated <kind>.<mode> channels" },
    overfetch: { type: "int", default: 20, help: "Per-channel candidate window before parent collapse" },
    rankConstant: { type: "int", default: 60, help: "Reciprocal-rank-fusion constant" },
    collapse: { default: "chunk", help: "Collapse results by chunk or unit" },
    indexPath: { help: "New persistent Bleve index path (must not already exist)" },
  },
});
