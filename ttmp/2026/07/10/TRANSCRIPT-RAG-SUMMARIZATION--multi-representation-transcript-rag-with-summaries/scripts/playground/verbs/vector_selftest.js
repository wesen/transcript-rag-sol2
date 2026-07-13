const fs = require("fs");
const path = require("path");
const rag = require("./lib/rag");
const bleveRag = require("./lib/bleve-rag");

__package__({ name: "vector-tests", short: "Run deterministic v2 representation-index tests" });

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sourceChunk(key, parentUnitKey, text, ordinal) {
  return {
    schema: "transcript-rag-source-chunk/v2",
    key,
    parentUnitKey,
    text,
    citation: { sessionId: "fixture", ordinalStart: ordinal, ordinalEnd: ordinal, anchorOrdinal: ordinal },
  };
}

function representation(kind, suffix, text, parentChunkKey, parentUnitKey) {
  return {
    schema: "transcript-rag-representation/v2",
    key: `representation:v2/${suffix}`,
    parentChunkKey,
    parentUnitKey,
    sessionId: "fixture",
    kind,
    text,
    textHash: `sha256:${rag.utilities.sha256(text)}`,
    citation: { sessionId: "fixture", ordinalStart: 1, ordinalEnd: 1, anchorOrdinal: 1 },
    generator: kind === "raw" ? null : { settingsFingerprint: "sha256:fixture-generator" },
  };
}

function representationIndexTests() {
  const root = path.join("work", "representation-index-selftest");
  fs.rmSync(root, { recursive: true, force: true });
  const chunks = [
    sourceChunk("chunk-a", "unit:v1/a", "original transcript evidence for chunk A", 1),
    sourceChunk("chunk-b", "unit:v1/a", "original transcript evidence for chunk B", 2),
  ];
  const representations = [
    representation("raw", "raw", "raw evidence unique-token", "chunk-a", "unit:v1/a"),
    representation("summary", "summary", "summary unique-token decision", "chunk-a", "unit:v1/a"),
    representation("question", "question-a-1", "which unique-token decision was made", "chunk-a", "unit:v1/a"),
    representation("question", "question-a-2", "where is the unique-token decision recorded", "chunk-a", "unit:v1/a"),
    representation("question", "question-b", "which unique-token concern applies", "chunk-b", "unit:v1/a"),
  ];
  const index = bleveRag.create({ path: root, chunks, embedder: rag.embeddings.hash({ dimensions: 32 }) });
  try {
    const indexed = index.indexRepresentations(representations);
    assert(indexed.indexedRepresentations === 5, "expected five indexed representations");
    const lexical = index.searchChannel({ kind: "summary", mode: "lexical", query: "unique-token", overfetch: 10 });
    assert(lexical.length === 1 && lexical[0].representationKind === "summary", "lexical kind filter leaked another representation");
    assert(lexical[0].parentChunkKey === "chunk-a" && lexical[0].representationKey.endsWith("summary"), "normalized lexical hit lost identity");
    const vector = index.searchChannel({ kind: "question", mode: "vector", query: "unique-token decision", overfetch: 10 });
    assert(vector.length === 3 && vector.every(hit => hit.representationKind === "question"), "KNN kind filter leaked another representation");
    index.indexRepresentations(representations);
    assert(index.describe().indexedRepresentations === 5, "representation upsert changed document count");
    const fused = index.retrieve("unique-token", {
      channels: ["raw.lexical", "summary.lexical", "question.lexical"],
      limit: 2,
      overfetch: 10,
      rankConstant: 60,
      collapse: "chunk",
    });
    assert(fused.length === 2, "expected both parent chunks after RRF");
    assert(fused[0].parentChunkKey === "chunk-a", "cross-channel RRF did not rank chunk A first");
    assert(Object.keys(fused[0].components).length === 3, "chunk A should contribute once through each channel");
    assert(fused[0].components["question.lexical"].rank === 1, "duplicate questions were not collapsed within their channel");
    assert(fused[0].evidence.text === chunks[0].text, "retrieval did not hydrate original source text");
    assert(fused[0].evidence.citation.anchorOrdinal === 1, "retrieval did not preserve source citation");
    const unitCollapsed = index.retrieve("unique-token", {
      channels: ["question.lexical"], limit: 2, overfetch: 10, rankConstant: 60, collapse: "unit",
    });
    assert(unitCollapsed.length === 1 && unitCollapsed[0].parentUnitKey === "unit:v1/a", "unit collapse did not merge chunk parents");
    assert(unitCollapsed[0].evidence.key === "chunk-a", "unit collapse representative evidence is not deterministic");
    return { status: "pass", checks: ["lexical-kind-isolation", "knn-kind-isolation", "normalized-hit-fields", "idempotent-upsert", "channel-local-parent-deduplication", "parent-rrf", "source-hydration", "unit-collapse"] };
  } finally {
    index.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

__verb__("representationIndexTests", { name: "representation-index-tests", short: "Validate v2 persistent representation index boundaries" });
