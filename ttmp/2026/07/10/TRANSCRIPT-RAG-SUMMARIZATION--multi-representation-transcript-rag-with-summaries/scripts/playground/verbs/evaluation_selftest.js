const evaluation = require("./lib/evaluation");

__package__({
  name: "evaluation-tests",
  short: "Run deterministic retrieval metric contract tests",
});

function assertClose(actual, expected, name) {
  if (Math.abs(actual - expected) > 1e-12) throw new Error(`${name}: expected ${expected}, got ${actual}`);
}

function metricTests() {
  const judgment = { id: "graded", query: "q", relevance: { a: 3, c: 1 } };
  const result = evaluation.metrics(
    [{ unitKey: "a" }, { unitKey: "b" }, { unitKey: "c" }],
    judgment,
    3,
  );
  assertClose(result.precisionAtK, 2 / 3, "precision@3");
  assertClose(result.recallAtK, 1, "recall@3");
  assertClose(result.hitRateAtK, 1, "hit-rate@3");
  assertClose(result.reciprocalRank, 1, "reciprocal-rank");
  if (!(result.ndcgAtK > 0 && result.ndcgAtK <= 1)) throw new Error(`nDCG out of range: ${result.ndcgAtK}`);
  const miss = evaluation.metrics([{ unitKey: "x" }], judgment, 1);
  assertClose(miss.reciprocalRank, 0, "miss reciprocal-rank");
  assertClose(miss.hitRateAtK, 0, "miss hit-rate");
  return {
    status: "pass",
    checks: ["precision", "recall", "hit-rate", "mrr", "graded-ndcg", "miss-case"],
    gradedFixture: result,
  };
}

__verb__("metricTests", {
  name: "metric-tests",
  short: "Validate exact metric values and graded nDCG bounds",
});
