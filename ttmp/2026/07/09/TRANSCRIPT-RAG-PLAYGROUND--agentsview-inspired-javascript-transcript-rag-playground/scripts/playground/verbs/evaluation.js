const fs = require("fs");
const rag = require("./lib/rag");
const evaluation = require("./lib/evaluation");
const embedderProfiles = require("./lib/embedder-profiles");
const generations = require("./lib/generations");

__package__({
  name: "rag-eval",
  short: "Evaluate active transcript RAG generations against graded unit judgments",
});

const ALLOWED_MODES = new Set(["lexical", "semantic", "native-rrf", "unit-rrf"]);

function parseModes(value) {
  const modes = String(value || "unit-rrf").split(",").map(item => item.trim()).filter(Boolean);
  for (const mode of modes) if (!ALLOWED_MODES.has(mode)) throw new Error(`unknown evaluation mode ${mode}`);
  return modes;
}

function writeJsonAtomic(file, value) {
  const temporary = `${file}.tmp-${Date.now()}`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o644 });
  fs.renameSync(temporary, file);
}

function runEvaluation(datasetFile, root, modes, limit, reportFile) {
  const datasetText = fs.readFileSync(datasetFile, "utf8");
  const dataset = JSON.parse(datasetText);
  const manifest = generations.activeManifest(root);
  const embedder = embedderProfiles.fromSpec(manifest.plan.embedder);
  const active = generations.openActive({ root, embedder });
  try {
    const body = evaluation.evaluate({
      dataset,
      modes: parseModes(modes),
      limit,
      search: (query, searchOptions) => active.index.search(query, {
        ...searchOptions,
        overfetch: Math.max(Number(limit) * 4, 200),
        rankConstant: 60,
      }),
    });
    const report = {
      schema: "transcript-rag-evaluation-report/v1",
      generatedAt: new Date().toISOString(),
      datasetFingerprint: rag.utilities.fingerprint(dataset),
      generation: {
        generationId: manifest.generationId,
        planFingerprint: manifest.planFingerprint,
        corpusFingerprint: manifest.corpusFingerprint,
        embedder: manifest.plan.embedder,
      },
      ...body,
    };
    if (reportFile) writeJsonAtomic(reportFile, report);
    return report;
  } finally {
    active.index.close();
  }
}

__verb__("runEvaluation", {
  name: "run",
  short: "Run multiple retrieval modes and optionally write a JSON experiment report",
  fields: {
    datasetFile: { argument: true, help: "Path to transcript-rag-evaluation/v1 JSON" },
    root: { argument: true, help: "Generation store root" },
    modes: { default: "lexical,semantic,native-rrf,unit-rrf", help: "Comma-separated retrieval modes" },
    limit: { type: "int", default: 3, help: "Evaluation cutoff K" },
    reportFile: { help: "Optional JSON experiment report path" },
  },
});

function verifyReport(reportFile) {
  const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  if (report.schema !== "transcript-rag-evaluation-report/v1") throw new Error(`unexpected report schema ${report.schema}`);
  const modes = Object.keys(report.modes || {});
  if (modes.length !== 4) throw new Error(`expected four modes, got ${modes.length}`);
  for (const mode of modes) {
    const result = report.modes[mode];
    if (result.aggregate.queryCount !== report.dataset.queryCount) throw new Error(`${mode} query count mismatch`);
    for (const query of result.queries) {
      const keys = query.hits.map(hit => hit.unitKey);
      if (new Set(keys).size !== keys.length) throw new Error(`${mode}/${query.id} contains duplicate units`);
    }
  }
  const unit = report.modes["unit-rrf"].aggregate;
  if (unit.meanRecallAtK < 0.5) throw new Error(`unit-rrf mean recall is unexpectedly low: ${unit.meanRecallAtK}`);
  if (unit.meanReciprocalRank <= 0) throw new Error("unit-rrf retrieved no relevant first hit");
  return {
    status: "pass",
    datasetFingerprint: report.datasetFingerprint,
    generationId: report.generation.generationId,
    unitRrf: unit,
    checks: ["four-modes", "query-counts", "unit-unique-hits", "unit-rrf-recall", "unit-rrf-mrr"],
  };
}

__verb__("verifyReport", {
  name: "verify-report",
  short: "Assert report schema, coverage, unique units, and minimum retrieval signal",
  fields: { reportFile: { argument: true, help: "Evaluation report JSON path" } },
});
