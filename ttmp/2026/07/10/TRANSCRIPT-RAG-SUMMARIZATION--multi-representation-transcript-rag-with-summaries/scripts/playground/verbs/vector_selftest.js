const fs = require("fs");
const path = require("path");
const rag = require("./lib/rag");
const bleveRag = require("./lib/bleve-rag");

__package__({ name: "vector-tests", short: "Run deterministic v2 representation-index tests" });

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function representation(kind, suffix, text, parentChunkKey) {
  return {
    schema: "transcript-rag-representation/v2",
    key: `representation:v2/${suffix}`,
    parentChunkKey,
    parentUnitKey: `unit:v1/${parentChunkKey}`,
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
  const representations = [
    representation("raw", "raw", "raw evidence unique-token", "chunk-a"),
    representation("summary", "summary", "summary unique-token decision", "chunk-a"),
    representation("question", "question", "which unique-token decision was made", "chunk-a"),
  ];
  const index = bleveRag.create({ path: root, embedder: rag.embeddings.hash({ dimensions: 32 }) });
  try {
    const indexed = index.indexRepresentations(representations);
    assert(indexed.indexedRepresentations === 3, "expected three indexed representations");
    const lexical = index.searchChannel({ kind: "summary", mode: "lexical", query: "unique-token", overfetch: 10 });
    assert(lexical.length === 1 && lexical[0].representationKind === "summary", "lexical kind filter leaked another representation");
    assert(lexical[0].parentChunkKey === "chunk-a" && lexical[0].representationKey.endsWith("summary"), "normalized lexical hit lost identity");
    const vector = index.searchChannel({ kind: "question", mode: "vector", query: "unique-token decision", overfetch: 10 });
    assert(vector.length === 1 && vector[0].representationKind === "question", "KNN kind filter leaked another representation");
    index.indexRepresentations(representations);
    assert(index.describe().indexedRepresentations === 3, "representation upsert changed document count");
    return { status: "pass", checks: ["lexical-kind-isolation", "knn-kind-isolation", "normalized-hit-fields", "idempotent-upsert"] };
  } finally {
    index.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

__verb__("representationIndexTests", { name: "representation-index-tests", short: "Validate v2 persistent representation index boundaries" });
