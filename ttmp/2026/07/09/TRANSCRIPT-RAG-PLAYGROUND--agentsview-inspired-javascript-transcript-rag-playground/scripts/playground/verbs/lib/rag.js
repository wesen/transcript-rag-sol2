const mt = require("minitrace");
const gp = require("geppetto");

function requirePositiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

function minitraceFile(path) {
  if (!path) throw new Error("minitrace file path is required");
  return {
    kind: "minitrace-file",
    describe: () => ({ kind: "minitrace-file", path }),
    load: () => {
      const session = mt.session().File(path).Open();
      try {
        return session.query(`
          SELECT session_id, turn_index, role, COALESCE(content, '') AS content
          FROM turns
          ORDER BY session_id, turn_index
        `);
      } finally {
        session.close();
      }
    },
  };
}

function agentsViewRuns() {
  return {
    name: "agentsview-runs-v1",
    apply: rows => {
      const units = [];
      let run = [];

      const closeRun = () => {
        if (run.length === 0) return;
        units.push({
          key: `run:${run[0].session_id}:${run[0].turn_index}`,
          sessionId: run[0].session_id,
          kind: "run",
          ordinalStart: run[0].turn_index,
          ordinalEnd: run[run.length - 1].turn_index,
          members: run.map(row => row.turn_index),
          content: run.map(row => row.content).join("\n\n"),
        });
        run = [];
      };

      for (const row of rows) {
        if (!row.content || (row.role !== "user" && row.role !== "assistant")) {
          continue;
        }
        if (row.role === "user") {
          closeRun();
          units.push({
            key: `user:${row.session_id}:${row.turn_index}`,
            sessionId: row.session_id,
            kind: "user",
            ordinalStart: row.turn_index,
            ordinalEnd: row.turn_index,
            members: [row.turn_index],
            content: row.content,
          });
        } else {
          if (run.length > 0 && run[0].session_id !== row.session_id) closeRun();
          run.push(row);
        }
      }
      closeRun();
      return units;
    },
  };
}

function runeChunks(options) {
  const size = Number(options?.size || 8192);
  const overlap = Number(options?.overlap ?? Math.floor(size * 0.15));
  requirePositiveInteger(size, "chunk size");
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= size) {
    throw new Error("chunk overlap must be an integer in [0, size)");
  }

  return {
    name: "rune-window-v1",
    describe: () => ({ name: "rune-window-v1", size, overlap }),
    apply: units => {
      const chunks = [];
      const stride = size - overlap;
      for (const unit of units) {
        const runes = Array.from(unit.content);
        if (runes.length === 0) continue;
        for (let start = 0, index = 0; start < runes.length; start += stride, index += 1) {
          const end = Math.min(start + size, runes.length);
          chunks.push({
            key: `${unit.key}:chunk:${index}`,
            unitKey: unit.key,
            sessionId: unit.sessionId,
            kind: unit.kind,
            ordinalStart: unit.ordinalStart,
            ordinalEnd: unit.ordinalEnd,
            chunkIndex: index,
            runeStart: start,
            runeEnd: end,
            content: runes.slice(start, end).join(""),
          });
          if (end === runes.length) break;
        }
      }
      return chunks;
    },
  };
}

function hashEmbedding(options) {
  const dimensions = Number(options?.dimensions || 64);
  requirePositiveInteger(dimensions, "embedding dimensions");

  function embed(text) {
    const vector = Array(dimensions).fill(0);
    const normalized = String(text).toLowerCase();
    for (let i = 0; i < normalized.length; i += 1) {
      const code = normalized.charCodeAt(i);
      vector[(code * 31 + i * 17) % dimensions] += 1;
    }
    return vector;
  }

  return {
    name: "deterministic-hash-smoke-only",
    model: () => ({ name: "deterministic-hash-smoke-only", dimensions }),
    embed,
    embedBatch: texts => texts.map(embed),
  };
}

function geppettoEmbedding(settings) {
  const provider = gp.embeddings(settings);
  return {
    name: "geppetto",
    model: () => provider.model(),
    embed: text => provider.embed(text),
    embedBatch: texts => provider.embedBatch(texts),
  };
}

function cosine(a, b) {
  if (a.length !== b.length) throw new Error("vector dimensions differ");
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

function memoryIndex() {
  return {
    name: "memory-cosine-v1",
    build: (chunks, embedder) => {
      const vectors = embedder.embedBatch(chunks.map(chunk => chunk.content));
      return {
        count: () => chunks.length,
        search: (query, options) => {
          const limit = Number(options?.limit || 5);
          requirePositiveInteger(limit, "search limit");
          const queryVector = embedder.embed(query);
          return chunks
            .map((chunk, i) => ({ ...chunk, score: cosine(queryVector, vectors[i]) }))
            .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
            .slice(0, limit);
        },
      };
    },
  };
}

function pipeline() {
  const spec = {
    source: null,
    documentStrategy: null,
    chunker: null,
    embedder: null,
    index: null,
  };
  const builder = {
    source(value) { spec.source = value; return builder; },
    documents(value) { spec.documentStrategy = value; return builder; },
    chunker(value) { spec.chunker = value; return builder; },
    embedder(value) { spec.embedder = value; return builder; },
    index(value) { spec.index = value; return builder; },
    inspect() {
      const compiled = compile(spec, false);
      return compiled.inspect();
    },
    build() { return compile(spec, true); },
  };
  return builder;
}

function compile(spec, requireSearch) {
  if (!spec.source) throw new Error("pipeline source is required");
  if (!spec.documentStrategy) throw new Error("document strategy is required");
  if (!spec.chunker) throw new Error("chunker is required");
  if (requireSearch && !spec.embedder) throw new Error("embedder is required");
  if (requireSearch && !spec.index) throw new Error("index is required");

  const rows = spec.source.load();
  const units = spec.documentStrategy.apply(rows);
  const chunks = spec.chunker.apply(units);
  const snapshot = {
    source: spec.source.describe(),
    documentStrategy: spec.documentStrategy.name,
    chunker: spec.chunker.describe(),
    rowCount: rows.length,
    unitCount: units.length,
    chunkCount: chunks.length,
    units,
    chunks,
  };
  if (!requireSearch) return { inspect: () => snapshot };

  const index = spec.index.build(chunks, spec.embedder);
  return {
    inspect: () => ({
      ...snapshot,
      embedder: spec.embedder.model(),
      index: { name: spec.index.name, count: index.count() },
    }),
    search: (query, options) => index.search(query, options),
  };
}

module.exports = {
  pipeline,
  sources: { minitraceFile },
  documents: { agentsViewRuns },
  chunkers: { runes: runeChunks },
  embedders: { hash: hashEmbedding, geppetto: geppettoEmbedding },
  indexes: { memory: memoryIndex },
};
