const bleveRag = require("./lib/bleve-rag");

__package__({
  name: "vector-tests",
  short: "Run deterministic tests for unit-level retrieval fusion",
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function hit(unitKey, chunkKey, rank, score) {
  return {
    unitKey,
    chunkKey,
    rank,
    score,
    sessionId: "fixture",
    kind: "assistant-run",
    text: chunkKey,
    contentHash: `hash:${chunkKey}`,
    citation: { sessionId: "fixture", ordinalStart: rank, ordinalEnd: rank, anchorOrdinal: rank },
  };
}

function fusionTests() {
  const lexical = [
    hit("unit-a", "a-lexical-1", 1, 9.0),
    hit("unit-a", "a-lexical-2", 2, 8.0),
    hit("unit-d", "d-lexical", 3, 7.5),
    hit("unit-b", "b-lexical", 4, 7.0),
  ];
  const semantic = [
    hit("unit-b", "b-semantic", 1, 0.95),
    hit("unit-c", "c-semantic", 2, 0.90),
    hit("unit-a", "a-semantic", 3, 0.85),
  ];
  const result = bleveRag.fuseUnitRrf(lexical, semantic, { limit: 3, rankConstant: 60 });
  assert(result.length === 3, `expected three units, got ${result.length}`);
  assert(new Set(result.map(item => item.unitKey)).size === 3, "fused results contain duplicate units");
  const unitA = result.find(item => item.unitKey === "unit-a");
  assert(unitA.components.lexical.rank === 1, "unit collapse did not retain the best lexical chunk rank");
  assert(unitA.components.semantic.rank === 3, "semantic component rank was lost");
  assert(unitA.components.lexical.score === 9.0, "lexical component score was lost");
  assert(result[0].unitKey === "unit-a", "unit-level RRF ordering is not deterministic");
  assert(result[0].score > result[1].score, "RRF score did not reflect component ranks");
  return {
    status: "pass",
    checks: [
      "duplicate-chunks-collapse-before-fusion",
      "component-ranks-and-scores-preserved",
      "deterministic-unit-order",
    ],
    hits: result,
  };
}

__verb__("fusionTests", {
  name: "fusion-tests",
  short: "Validate explicit unit-level RRF independently of Bleve scoring",
});
