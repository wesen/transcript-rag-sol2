const rag = require("./lib/rag");

__package__({ name: "ingestion", short: "Validate normalized transcript-RAG corpus manifests" });

function validateManifest(manifestFile) {
  const source = rag.sources.minitraceManifest(manifestFile);
  const rows = source.load();
  if (rows.length === 0) throw new Error("normalized corpus has no turns");
  const sessions = Array.from(new Set(rows.map(row => row.session_id))).sort();
  if (sessions.some(id => !id)) throw new Error("normalized corpus has an empty session id");
  if (rows.some(row => !Number.isInteger(row.turn_index) || row.turn_index < 0)) throw new Error("normalized corpus has an invalid turn index");
  return {
    status: "pass",
    source: source.describe(),
    turnCount: rows.length,
    sessionIds: sessions,
    roleCounts: rows.reduce((counts, row) => { counts[row.role] = (counts[row.role] || 0) + 1; return counts; }, {}),
  };
}

__verb__("validateManifest", {
  name: "validate-manifest",
  short: "Open every minitrace archive named by a corpus manifest and verify rows",
  fields: { manifestFile: { argument: true, help: "Path to transcript-rag-pi-corpus-manifest/v1 JSON" } },
});
