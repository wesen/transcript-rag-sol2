const mt = require("minitrace");
const gp = require("geppetto");

const UNIT_SEPARATOR = "\n\n";

function requirePositiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

function utf8Bytes(value) {
  const bytes = [];
  for (const character of String(value)) {
    const codePoint = character.codePointAt(0);
    if (codePoint <= 0x7f) {
      bytes.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >>> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(
        0xe0 | (codePoint >>> 12),
        0x80 | ((codePoint >>> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >>> 18),
        0x80 | ((codePoint >>> 12) & 0x3f),
        0x80 | ((codePoint >>> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return bytes;
}

function utf8ByteLength(value) {
  return utf8Bytes(value).length;
}

// Small, dependency-free SHA-256 implementation. Keeping this in JavaScript lets
// plans and identities remain deterministic in every xgoja host configuration.
function sha256(value) {
  const constants = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const bytes = utf8Bytes(value);
  const originalLength = bytes.length;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const highBits = Math.floor(originalLength / 0x20000000);
  const lowBits = (originalLength << 3) >>> 0;
  for (let shift = 24; shift >= 0; shift -= 8) bytes.push((highBits >>> shift) & 0xff);
  for (let shift = 24; shift >= 0; shift -= 8) bytes.push((lowBits >>> shift) & 0xff);

  const rotateRight = (word, bits) => (word >>> bits) | (word << (32 - bits));
  for (let offset = 0; offset < bytes.length; offset += 64) {
    const words = Array(64).fill(0);
    for (let i = 0; i < 16; i += 1) {
      const at = offset + i * 4;
      words[i] = ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotateRight(words[i - 15], 7) ^ rotateRight(words[i - 15], 18) ^ (words[i - 15] >>> 3);
      const s1 = rotateRight(words[i - 2], 17) ^ rotateRight(words[i - 2], 19) ^ (words[i - 2] >>> 10);
      words[i] = (words[i - 16] + s0 + words[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const upperE = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temporary1 = (h + upperE + choose + constants[i] + words[i]) >>> 0;
      const upperA = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temporary2 = (upperA + majority) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temporary1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temporary1 + temporary2) >>> 0;
    }
    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }
  return hash.map(word => word.toString(16).padStart(8, "0")).join("");
}

function stableStringify(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonical JSON cannot encode a non-finite number");
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (typeof value === "object") {
    const fields = Object.keys(value)
      .filter(key => value[key] !== undefined)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`);
    return `{${fields.join(",")}}`;
  }
  throw new Error(`canonical JSON cannot encode ${typeof value}`);
}

function fingerprint(value) {
  return `sha256:${sha256(stableStringify(value))}`;
}

function normalizeRows(rows) {
  return rows.map(row => ({
    session_id: String(row.session_id || ""),
    turn_index: Number(row.turn_index),
    role: String(row.role || ""),
    content: String(row.content || ""),
  }));
}

function rowsSource(rows, options) {
  const sourceRows = normalizeRows(rows || []);
  const id = String(options?.id || "inline");
  return {
    kind: "rows",
    describe: () => ({ kind: "rows", id }),
    plan: () => ({ kind: "rows" }),
    load: () => sourceRows.map(row => ({ ...row })),
  };
}

function minitraceFile(path) {
  if (!path) throw new Error("minitrace file path is required");
  return {
    kind: "minitrace-file",
    describe: () => ({ kind: "minitrace-file", path }),
    plan: () => ({ kind: "minitrace-file", schema: "turns-v1" }),
    load: () => {
      const session = mt.session().File(path).Open();
      try {
        return normalizeRows(session.query(`
          SELECT session_id, turn_index, role, COALESCE(content, '') AS content
          FROM turns
          ORDER BY session_id, turn_index
        `));
      } finally {
        session.close();
      }
    },
  };
}

function encodeKeyPart(value) {
  return encodeURIComponent(String(value));
}

function createUnit(kind, rows) {
  if (rows.length === 0) throw new Error("cannot create a unit without members");
  const members = [];
  const contentParts = [];
  let runeCursor = 0;
  let byteCursor = 0;
  rows.forEach((row, index) => {
    if (index > 0) {
      contentParts.push(UNIT_SEPARATOR);
      runeCursor += Array.from(UNIT_SEPARATOR).length;
      byteCursor += utf8ByteLength(UNIT_SEPARATOR);
    }
    const content = String(row.content);
    const runeLength = Array.from(content).length;
    const byteLength = utf8ByteLength(content);
    members.push({
      ordinal: row.turn_index,
      role: row.role,
      runeStart: runeCursor,
      runeEnd: runeCursor + runeLength,
      byteStart: byteCursor,
      byteEnd: byteCursor + byteLength,
      contentHash: `sha256:${sha256(content)}`,
    });
    contentParts.push(content);
    runeCursor += runeLength;
    byteCursor += byteLength;
  });
  const sessionId = rows[0].session_id;
  const ordinalStart = rows[0].turn_index;
  const ordinalEnd = rows[rows.length - 1].turn_index;
  const content = contentParts.join("");
  return {
    key: `unit:v1/${kind}/${encodeKeyPart(sessionId)}/${ordinalStart}-${ordinalEnd}`,
    sessionId,
    kind,
    ordinalStart,
    ordinalEnd,
    members,
    content,
    runeLength: runeCursor,
    byteLength: byteCursor,
    contentHash: `sha256:${sha256(content)}`,
  };
}

function agentsViewRuns() {
  return {
    name: "agentsview-runs-v1",
    describe: () => ({ name: "agentsview-runs-v1", assistantGrouping: "until-next-user" }),
    apply: inputRows => {
      const rows = normalizeRows(inputRows);
      const units = [];
      let run = [];
      const closeRun = () => {
        if (run.length > 0) units.push(createUnit("assistant-run", run));
        run = [];
      };
      for (const row of rows) {
        if (!row.content || (row.role !== "user" && row.role !== "assistant")) continue;
        if (row.role === "user") {
          closeRun();
          units.push(createUnit("user", [row]));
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

function individualTurns() {
  return {
    name: "individual-turns-v1",
    describe: () => ({ name: "individual-turns-v1", roles: ["user", "assistant"] }),
    apply: inputRows => normalizeRows(inputRows)
      .filter(row => row.content && (row.role === "user" || row.role === "assistant"))
      .map(row => createUnit(row.role, [row])),
  };
}

function chunkFromRange(unit, runes, byteOffsets, start, end, index, chunkerName) {
  const intersecting = unit.members.filter(member => member.runeStart < end && member.runeEnd > start);
  const center = start + (end - start) / 2;
  const anchor = intersecting.reduce((best, member) => {
    const distance = Math.abs((member.runeStart + member.runeEnd) / 2 - center);
    return !best || distance < best.distance ? { member, distance } : best;
  }, null);
  const content = runes.slice(start, end).join("");
  return {
    key: `${unit.key}/chunk/${index}`,
    unitKey: unit.key,
    sessionId: unit.sessionId,
    kind: unit.kind,
    ordinalStart: intersecting.length > 0 ? intersecting[0].ordinal : unit.ordinalStart,
    ordinalEnd: intersecting.length > 0 ? intersecting[intersecting.length - 1].ordinal : unit.ordinalEnd,
    memberOrdinals: intersecting.map(member => member.ordinal),
    anchorOrdinal: anchor ? anchor.member.ordinal : unit.ordinalStart,
    chunkIndex: index,
    chunker: chunkerName,
    runeStart: start,
    runeEnd: end,
    byteStart: byteOffsets[start],
    byteEnd: byteOffsets[end],
    content,
    contentHash: `sha256:${sha256(content)}`,
    citation: {
      sessionId: unit.sessionId,
      ordinalStart: intersecting.length > 0 ? intersecting[0].ordinal : unit.ordinalStart,
      ordinalEnd: intersecting.length > 0 ? intersecting[intersecting.length - 1].ordinal : unit.ordinalEnd,
      anchorOrdinal: anchor ? anchor.member.ordinal : unit.ordinalStart,
    },
  };
}

function chunkUnit(unit, ranges, chunkerName) {
  const runes = Array.from(unit.content);
  const byteOffsets = [0];
  for (const rune of runes) byteOffsets.push(byteOffsets[byteOffsets.length - 1] + utf8ByteLength(rune));
  return ranges.map((range, index) => chunkFromRange(unit, runes, byteOffsets, range.start, range.end, index, chunkerName));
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
        const length = Array.from(unit.content).length;
        const ranges = [];
        for (let start = 0; start < length; start += stride) {
          const end = Math.min(start + size, length);
          ranges.push({ start, end });
          if (end === length) break;
        }
        chunks.push(...chunkUnit(unit, ranges, "rune-window-v1"));
      }
      return chunks;
    },
  };
}

function wholeUnits() {
  return {
    name: "whole-unit-v1",
    describe: () => ({ name: "whole-unit-v1" }),
    apply: units => units.flatMap(unit => {
      const length = Array.from(unit.content).length;
      return length === 0 ? [] : chunkUnit(unit, [{ start: 0, end: length }], "whole-unit-v1");
    }),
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
    describe: () => ({ name: "memory-cosine-v1", metric: "cosine" }),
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

function componentDiagnostic(errors, component, value, requiredMethods) {
  if (!value) {
    errors.push({ code: `missing-${component}`, path: component, message: `${component} is required` });
    return;
  }
  for (const method of requiredMethods) {
    if (typeof value[method] !== "function") {
      errors.push({
        code: `invalid-${component}`,
        path: `${component}.${method}`,
        message: `${component} must implement ${method}()`,
      });
    }
  }
}

function diagnose(spec, requireSearch) {
  const errors = [];
  const warnings = [];
  componentDiagnostic(errors, "source", spec.source, ["describe", "plan", "load"]);
  componentDiagnostic(errors, "documentStrategy", spec.documentStrategy, ["describe", "apply"]);
  componentDiagnostic(errors, "chunker", spec.chunker, ["describe", "apply"]);
  if (requireSearch) {
    componentDiagnostic(errors, "embedder", spec.embedder, ["model", "embed", "embedBatch"]);
    componentDiagnostic(errors, "index", spec.index, ["describe", "build"]);
  } else {
    if (spec.embedder) componentDiagnostic(errors, "embedder", spec.embedder, ["model", "embed", "embedBatch"]);
    if (spec.index) componentDiagnostic(errors, "index", spec.index, ["describe", "build"]);
  }
  if (spec.embedder?.name === "deterministic-hash-smoke-only") {
    warnings.push({
      code: "non-semantic-embedder",
      path: "embedder",
      message: "the deterministic hash embedder tests plumbing but does not model semantic similarity",
    });
  }
  return { valid: errors.length === 0, errors, warnings };
}

function makePlan(spec, requireSearch) {
  const plan = {
    schema: "transcript-rag-plan/v1",
    source: spec.source.plan(),
    documents: spec.documentStrategy.describe(),
    chunker: spec.chunker.describe(),
  };
  if (requireSearch || spec.embedder) plan.embedder = spec.embedder.model();
  if (requireSearch || spec.index) plan.index = spec.index.describe();
  return { ...plan, fingerprint: fingerprint(plan) };
}

function throwDiagnostics(diagnostics) {
  const error = new Error(diagnostics.errors.map(item => `${item.path}: ${item.message}`).join("; "));
  error.name = "PipelineValidationError";
  error.diagnostics = diagnostics;
  throw error;
}

function pipeline() {
  const spec = { source: null, documentStrategy: null, chunker: null, embedder: null, index: null };
  const builder = {
    source(value) { spec.source = value; return builder; },
    documents(value) { spec.documentStrategy = value; return builder; },
    chunker(value) { spec.chunker = value; return builder; },
    embedder(value) { spec.embedder = value; return builder; },
    index(value) { spec.index = value; return builder; },
    validate(options) {
      const requireSearch = Boolean(options?.requireSearch);
      const diagnostics = diagnose(spec, requireSearch);
      return diagnostics.valid ? { ...diagnostics, plan: makePlan(spec, requireSearch) } : diagnostics;
    },
    plan(options) {
      const requireSearch = Boolean(options?.requireSearch);
      const diagnostics = diagnose(spec, requireSearch);
      if (!diagnostics.valid) throwDiagnostics(diagnostics);
      return makePlan(spec, requireSearch);
    },
    inspect() { return compile(spec, false).inspect(); },
    build() { return compile(spec, true); },
  };
  return builder;
}

function compile(spec, requireSearch) {
  const diagnostics = diagnose(spec, requireSearch);
  if (!diagnostics.valid) throwDiagnostics(diagnostics);
  const plan = makePlan(spec, requireSearch);
  const rows = normalizeRows(spec.source.load());
  const units = spec.documentStrategy.apply(rows);
  const chunks = spec.chunker.apply(units);
  const snapshot = {
    plan,
    diagnostics,
    source: spec.source.describe(),
    documentStrategy: spec.documentStrategy.name,
    chunker: spec.chunker.describe(),
    corpusFingerprint: fingerprint(rows),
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
      index: { ...spec.index.describe(), count: index.count() },
    }),
    search: (query, options) => index.search(query, options),
  };
}

module.exports = {
  pipeline,
  sources: { minitraceFile, rows: rowsSource },
  documents: { agentsViewRuns, turns: individualTurns },
  chunkers: { runes: runeChunks, whole: wholeUnits },
  embedders: { hash: hashEmbedding, geppetto: geppettoEmbedding },
  indexes: { memory: memoryIndex },
  utilities: { fingerprint, sha256, stableStringify, utf8ByteLength },
};
