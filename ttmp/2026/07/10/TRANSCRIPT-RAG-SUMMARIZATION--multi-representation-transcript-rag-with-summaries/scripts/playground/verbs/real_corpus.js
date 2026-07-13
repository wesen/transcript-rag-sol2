const rag = require("./lib/rag");
const bleveRag = require("./lib/bleve-rag");
const embedderProfiles = require("./lib/embedder-profiles");

const VARIANTS = {
  raw: { kinds: ["raw"], channels: ["raw.lexical", "raw.vector"] },
  summary: { kinds: ["summary"], channels: ["summary.lexical", "summary.vector"] },
  rawSummary: { kinds: ["raw", "summary"], channels: ["raw.lexical", "raw.vector", "summary.lexical", "summary.vector"] },
  rawQuestion: { kinds: ["raw", "question"], channels: ["raw.lexical", "raw.vector", "question.lexical", "question.vector"] },
  all: { kinds: ["raw", "summary", "question"], channels: ["raw.lexical", "raw.vector", "summary.lexical", "summary.vector", "question.lexical", "question.vector"] },
};

function experiment(manifestFile, indexPath, query, variant, cacheRoot, maxRunes, overlapSpans, embedProfile, summaryProfile, limit, overfetch) {
  const selected = VARIANTS[String(variant || "")];
  if (!selected) throw new Error(`unknown representation variant ${variant}`);
  const startedAt = Date.now();
  const usesGeneratedRepresentations = selected.kinds.some(kind => kind !== "raw");
  const summarizer = usesGeneratedRepresentations
    ? rag.representations.cachedSummarizer(
      rag.representations.geppettoSummarizer({ profile: summaryProfile, questionCount: 4, timeoutMs: 120000 }),
      { root: cacheRoot },
    )
    : null;
  const snapshot = rag.experiment()
    .source(rag.sources.minitraceManifest(manifestFile))
    .units(rag.units.agentsViewRuns())
    .chunks(rag.chunks.gojaTextRecursive({ maxRunes, overlapSpans }))
    .representations(usesGeneratedRepresentations
      ? rag.representations.compose(rag.representations.raw(), rag.representations.generated(summarizer))
      : rag.representations.raw())
    .inspect();
  const representations = snapshot.representations.filter(item => selected.kinds.includes(item.kind));
  const embedder = embedderProfiles.create(embedProfile);
  const index = bleveRag.create({ path: indexPath, chunks: snapshot.chunks, representations, embedder });
  try {
    return {
      schema: "transcript-rag-real-corpus-experiment/v1",
      variant,
      elapsedMs: Date.now() - startedAt,
      source: snapshot.source,
      corpusFingerprint: snapshot.corpusFingerprint,
      counts: { rows: snapshot.rowCount, units: snapshot.unitCount, chunks: snapshot.chunkCount, representations: representations.length },
      cache: summarizer ? summarizer.stats() : { hits: 0, misses: 0, writes: 0, enabled: false },
      embedder: embedder.model(),
      index: index.describe(),
      retrieval: index.retrieve(query, { channels: selected.channels, limit, overfetch, rankConstant: 60, collapse: "unit" }),
    };
  } finally {
    index.close();
  }
}

__package__({ name: "real-corpus", short: "Run explicit multi-representation experiments over a Pi corpus manifest" });
__verb__("experiment", {
  name: "run",
  short: "Build one persistent representation-index variant and retrieve source-grounded evidence",
  fields: {
    manifestFile: { argument: true, help: "Pi corpus source-manifest.json" },
    indexPath: { argument: true, help: "New persistent Bleve index path" },
    query: { argument: true, help: "Retrieval query" },
    variant: { default: "raw", help: "raw, summary, rawSummary, rawQuestion, or all" },
    cacheRoot: { default: "work/real-corpus-cache", help: "Summary cache directory" },
    maxRunes: { type: "int", default: 1200, help: "Maximum runes per source chunk" },
    overlapSpans: { type: "int", default: 0, help: "Overlapped goja-text spans" },
    embedProfile: { default: "ollama-nomic-embedding", help: "Geppetto embedding profile" },
    summaryProfile: { default: "ollama-summary-qwen3-4b", help: "Geppetto summary profile" },
    limit: { type: "int", default: 5, help: "Hydrated result limit" },
    overfetch: { type: "int", default: 30, help: "Per-channel candidate window" },
  },
});
