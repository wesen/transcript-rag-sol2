function positiveInteger(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${name} must be a positive integer`);
  return parsed;
}

function relevanceMap(judgment) {
  const map = new Map();
  for (const unitKey of judgment.relevantUnitKeys || []) map.set(String(unitKey), 1);
  for (const [unitKey, grade] of Object.entries(judgment.relevance || {})) {
    const parsed = Number(grade);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`invalid relevance grade for ${unitKey}`);
    if (parsed > 0) map.set(String(unitKey), parsed);
  }
  return map;
}

function dcg(grades) {
  return grades.reduce((total, grade, index) => total + (2 ** grade - 1) / Math.log2(index + 2), 0);
}

function metrics(hits, judgment, limit) {
  const k = positiveInteger(limit, "evaluation limit");
  const relevance = relevanceMap(judgment);
  if (relevance.size === 0) throw new Error(`judgment ${judgment.id || judgment.query} has no relevant units`);
  const top = hits.slice(0, k);
  const grades = top.map(hit => relevance.get(hit.unitKey) || 0);
  const relevantRetrieved = grades.filter(grade => grade > 0).length;
  const firstRelevant = grades.findIndex(grade => grade > 0);
  const idealGrades = Array.from(relevance.values()).sort((left, right) => right - left).slice(0, k);
  const idealDcg = dcg(idealGrades);
  return {
    precisionAtK: relevantRetrieved / k,
    recallAtK: relevantRetrieved / relevance.size,
    hitRateAtK: relevantRetrieved > 0 ? 1 : 0,
    reciprocalRank: firstRelevant < 0 ? 0 : 1 / (firstRelevant + 1),
    ndcgAtK: idealDcg === 0 ? 0 : dcg(grades) / idealDcg,
    relevantRetrieved,
    relevantTotal: relevance.size,
  };
}

function mean(values) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function aggregate(results, limit) {
  return {
    queryCount: results.length,
    limit,
    meanPrecisionAtK: mean(results.map(result => result.metrics.precisionAtK)),
    meanRecallAtK: mean(results.map(result => result.metrics.recallAtK)),
    meanHitRateAtK: mean(results.map(result => result.metrics.hitRateAtK)),
    meanReciprocalRank: mean(results.map(result => result.metrics.reciprocalRank)),
    meanNdcgAtK: mean(results.map(result => result.metrics.ndcgAtK)),
  };
}

function validateDataset(dataset) {
  if (dataset?.schema !== "transcript-rag-evaluation/v1") {
    throw new Error(`unsupported evaluation schema ${dataset?.schema}`);
  }
  if (!Array.isArray(dataset.queries) || dataset.queries.length === 0) {
    throw new Error("evaluation dataset requires at least one query");
  }
  const ids = new Set();
  for (const judgment of dataset.queries) {
    if (!judgment.id || ids.has(judgment.id)) throw new Error(`duplicate or missing judgment id ${judgment.id}`);
    ids.add(judgment.id);
    if (!judgment.query) throw new Error(`judgment ${judgment.id} has no query`);
    if (relevanceMap(judgment).size === 0) throw new Error(`judgment ${judgment.id} has no relevant units`);
  }
  return dataset;
}

function evaluate(options) {
  const dataset = validateDataset(options.dataset);
  const limit = positiveInteger(options.limit || 5, "evaluation limit");
  const modes = options.modes || [];
  if (modes.length === 0) throw new Error("evaluation requires at least one retrieval mode");
  const results = {};
  for (const mode of modes) {
    const queries = dataset.queries.map(judgment => {
      const search = options.search(judgment.query, { mode, limit });
      const hits = search.hits || [];
      return {
        id: judgment.id,
        query: judgment.query,
        metrics: metrics(hits, judgment, limit),
        hits: hits.map(hit => ({
          rank: hit.rank,
          unitKey: hit.unitKey,
          chunkKey: hit.chunkKey,
          score: hit.score,
          citation: hit.citation,
          components: hit.components,
        })),
      };
    });
    results[mode] = { aggregate: aggregate(queries, limit), queries };
  }
  return { dataset: { name: dataset.name, queryCount: dataset.queries.length }, limit, modes: results };
}

module.exports = { aggregate, dcg, evaluate, metrics, relevanceMap, validateDataset };
