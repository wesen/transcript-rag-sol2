const mt = require("minitrace");
const gp = require("geppetto");
const textChunking = require("chunking");
const fs = require("fs");
const path = require("path");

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

function minitraceManifest(path) {
  if (!path) throw new Error("minitrace manifest path is required");
  const fs = require("fs");
  const manifest = JSON.parse(fs.readFileSync(path, "utf8"));
  if (manifest.schema !== "transcript-rag-pi-corpus-manifest/v1") {
    throw new Error(`unsupported minitrace corpus manifest ${manifest.schema}`);
  }
  if (!Array.isArray(manifest.archives) || manifest.archives.length === 0) {
    throw new Error("minitrace corpus manifest requires at least one archive");
  }
  const archives = manifest.archives.map(String).sort();
  if (new Set(archives).size !== archives.length) throw new Error("minitrace corpus manifest has duplicate archives");
  return {
    kind: "minitrace-manifest",
    describe: () => ({ kind: "minitrace-manifest", path, archiveCount: archives.length }),
    plan: () => ({ kind: "minitrace-manifest", schema: manifest.schema, archiveCount: archives.length }),
    load: () => normalizeRows(archives.flatMap(archive => minitraceFile(archive).load()))
      .sort((left, right) => left.session_id.localeCompare(right.session_id) || left.turn_index - right.turn_index),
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

function sourceChunk(unit, packed, index, chunkingSpec) {
  const start = Number(packed.StartRune);
  const end = Number(packed.EndRune);
  const byteStart = Number(packed.StartByte);
  const byteEnd = Number(packed.EndByte);
  const intersecting = unit.members.filter(member => member.runeStart < end && member.runeEnd > start);
  const center = start + ((end - start) / 2);
  const anchor = intersecting.reduce((best, member) => {
    const distance = Math.abs((member.runeStart + member.runeEnd) / 2 - center);
    return !best || distance < best.distance ? { member, distance } : best;
  }, null);
  const text = String(packed.Text);
  const expected = Array.from(unit.content).slice(start, end).join("");
  if (text !== expected) throw new Error(`goja-text chunk ${index} does not match unit source range`);
  const textHash = `sha256:${sha256(text)}`;
  return {
    schema: "transcript-rag-source-chunk/v2",
    key: `chunk:v2/${sha256(unit.key).slice(0, 24)}/${index}`,
    unitKey: unit.key,
    sessionId: unit.sessionId,
    kind: unit.kind,
    ordinalStart: intersecting.length > 0 ? intersecting[0].ordinal : unit.ordinalStart,
    ordinalEnd: intersecting.length > 0 ? intersecting[intersecting.length - 1].ordinal : unit.ordinalEnd,
    memberOrdinals: intersecting.map(member => member.ordinal),
    anchorOrdinal: anchor ? anchor.member.ordinal : unit.ordinalStart,
    chunkIndex: index,
    runeStart: start,
    runeEnd: end,
    byteStart,
    byteEnd,
    text,
    textHash,
    headingPath: Array.from(packed.HeadingPath || []),
    level: String(packed.Level || ""),
    oversized: Boolean(packed.Oversized),
    chunking: { name: "goja-text-recursive-v1", spec: chunkingSpec },
    citation: {
      sessionId: unit.sessionId,
      ordinalStart: intersecting.length > 0 ? intersecting[0].ordinal : unit.ordinalStart,
      ordinalEnd: intersecting.length > 0 ? intersecting[intersecting.length - 1].ordinal : unit.ordinalEnd,
      anchorOrdinal: anchor ? anchor.member.ordinal : unit.ordinalStart,
    },
  };
}

function gojaTextRecursive(options) {
  const maxRunes = Number(options?.maxRunes || 8192);
  const overlapSpans = Number(options?.overlapSpans || 0);
  requirePositiveInteger(maxRunes, "maxRunes");
  if (!Number.isInteger(overlapSpans) || overlapSpans < 0) {
    throw new Error("overlapSpans must be a nonnegative integer");
  }
  const levels = Array.from(options?.levels || ["markdownSections", "markdownBlocks", "paragraphs", "lines", "runes"]);
  const atomic = Array.from(options?.atomic || ["fencedCodeBlock", "codeBlock", "htmlBlock"]);
  const config = { maxRunes, overlapSpans, levels, atomic };
  return {
    name: "goja-text-recursive-v1",
    describe: () => ({ name: "goja-text-recursive-v1", gojaTextVersion: "v0.1.2", ...config }),
    apply: units => {
      const chunks = [];
      for (const unit of units) {
        if (!unit.content) continue;
        const result = textChunking.recursive(unit.content, {
          maxUnits: maxRunes,
          measure: "runes",
          levels,
          overlap: { unit: "spans", value: overlapSpans },
          oversized: "error",
          atomic,
        });
        result.Chunks.forEach((packed, index) => chunks.push(sourceChunk(unit, packed, index, result.Spec)));
      }
      return chunks;
    },
  };
}

function representationKey(chunk, kind, ordinal) {
  return `representation:v2/${sha256(chunk.key).slice(0, 24)}/${kind}/${ordinal}`;
}

function makeRepresentation(chunk, kind, ordinal, text, generator) {
  const value = String(text);
  return {
    schema: "transcript-rag-representation/v2",
    key: representationKey(chunk, kind, ordinal),
    parentChunkKey: chunk.key,
    parentUnitKey: chunk.unitKey,
    sessionId: chunk.sessionId,
    kind,
    ordinal,
    text: value,
    textHash: `sha256:${sha256(value)}`,
    evidence: kind === "raw",
    citation: { ...chunk.citation },
    generator: generator || null,
  };
}

function rawRepresentations() {
  return {
    name: "raw-v2",
    describe: () => ({ name: "raw-v2", kinds: ["raw"] }),
    generate: chunks => chunks.map(chunk => makeRepresentation(chunk, "raw", 0, chunk.text, null)),
  };
}

function validateSummary(value) {
  const fields = ["decisions", "problems", "actions", "artifacts", "questions", "keywords"];
  if (!value || typeof value !== "object" || value.schema !== "transcript-rag-summary/v1") {
    throw new Error("summary must use transcript-rag-summary/v1");
  }
  if (typeof value.abstract !== "string") throw new Error("summary abstract must be a string");
  for (const field of fields) if (!Array.isArray(value[field]) || value[field].some(item => typeof item !== "string")) {
    throw new Error(`summary ${field} must be an array of strings`);
  }
  return value;
}

function renderSummary(summary) {
  const rows = [`Abstract: ${summary.abstract}`];
  for (const field of ["decisions", "problems", "actions", "artifacts", "questions", "keywords"]) {
    if (summary[field].length > 0) rows.push(`${field[0].toUpperCase()}${field.slice(1)}: ${summary[field].join("; ")}`);
  }
  return rows.join("\n");
}

function fixtureSummarizer(options) {
  const questionCount = Number(options?.questionCount || 2);
  requirePositiveInteger(questionCount, "questionCount");
  return {
    name: "fixture-structured-summary-v1",
    describe: () => ({ name: "fixture-structured-summary-v1", schema: "transcript-rag-summary/v1", questionCount }),
    summarize(chunk) {
      const sentences = String(chunk.text).split(/(?<=[.!?])\s+/).filter(Boolean);
      const abstract = sentences.slice(0, 2).join(" ").trim() || chunk.text;
      const words = Array.from(new Set((chunk.text.toLowerCase().match(/[a-z0-9_./-]{4,}/g) || []))).slice(0, 8);
      return validateSummary({
        schema: "transcript-rag-summary/v1",
        abstract,
        decisions: sentences.filter(value => /\b(decid|choose|selected|will use)\w*/i.test(value)).slice(0, 3),
        problems: sentences.filter(value => /\b(error|fail|problem|issue|broken)\w*/i.test(value)).slice(0, 3),
        actions: sentences.filter(value => /\b(add|fix|run|update|implement|create)\w*/i.test(value)).slice(0, 3),
        artifacts: Array.from(new Set(chunk.text.match(/(?:\.?\.?\/|\/)[A-Za-z0-9_./-]+|[A-Za-z0-9_.-]+\.(?:go|js|md|json|yaml)/g) || [])).slice(0, 6),
        questions: Array.from({ length: questionCount }, (_, index) => index === 0
          ? `What happened in ${chunk.kind} turns ${chunk.ordinalStart}-${chunk.ordinalEnd}?`
          : `Which details are recorded for ${words[index - 1] || "this passage"}?`),
        keywords: words,
      });
    },
  };
}

const SUMMARY_SYSTEM_PROMPT = `Return one JSON object and no surrounding prose or Markdown.
The object must use schema "transcript-rag-summary/v1" and contain exactly these fields:
schema, abstract, decisions, problems, actions, artifacts, questions, keywords.
abstract is a factual string. Every other content field is an array of strings.
Use empty arrays when the source does not support a category.
Do not add facts that are absent from the transcript passage.
questions must contain concise questions whose answers are present in the passage.`;

function geppettoSummarizer(options) {
  const profile = String(options?.profile || "ollama-summary-qwen3-4b");
  const timeoutMs = Number(options?.timeoutMs || 120000);
  const questionCount = Number(options?.questionCount || 4);
  requirePositiveInteger(timeoutMs, "summarizer timeoutMs");
  requirePositiveInteger(questionCount, "summarizer questionCount");
  const settings = gp.inferenceProfiles.resolve(profile);
  const snapshot = settings.toJSON();
  const identity = {
    name: "geppetto-structured-summary-v1",
    profile,
    chat: snapshot.chat || {},
    promptHash: `sha256:${sha256(SUMMARY_SYSTEM_PROMPT)}`,
    outputSchema: "transcript-rag-summary/v1",
    questionCount,
  };
  identity.settingsFingerprint = fingerprint({ profile, chat: identity.chat });
  const agent = gp.agent()
    .name("transcript-rag-summarizer")
    .inference(settings)
    .runDefaults({ timeoutMs })
    .build();
  return {
    name: identity.name,
    describe: () => ({ ...identity }),
    summarize(chunk) {
      const session = agent.session().id(`summary-${sha256(chunk.key).slice(0, 24)}`).build();
      try {
        const result = session.next()
          .system(SUMMARY_SYSTEM_PROMPT)
          .user(`Requested question count: ${questionCount}\n\nTranscript passage:\n${chunk.text}`)
          .run({ timeoutMs });
        return validateSummary(parseStructuredSummaryResponse(result.text()));
      } finally {
        session.close();
      }
    },
  };
}

function parseStructuredSummaryResponse(text) {
  let payload = String(text || "").trim();
  if (payload.startsWith("<think>")) {
    const closingTag = payload.indexOf("</think>");
    if (closingTag < 0) {
      throw new Error("structured summary response contains an unterminated <think> block");
    }
    payload = payload.slice(closingTag + "</think>".length).trim();
  }
  if (payload.startsWith("```")) {
    const firstNewline = payload.indexOf("\n");
    if (firstNewline < 0) {
      throw new Error("structured summary response contains an incomplete Markdown fence");
    }
    payload = payload.slice(firstNewline + 1).trim();
    if (payload.endsWith("```")) {
      payload = payload.slice(0, -3).trim();
    }
  }
  return JSON.parse(payload);
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${Date.now()}`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o644 });
  fs.renameSync(temporary, file);
}

function cachedSummarizer(summarizer, options) {
  const root = String(options?.root || "");
  if (!root) throw new Error("cached summarizer requires root");
  if (!summarizer || typeof summarizer.summarize !== "function" || typeof summarizer.describe !== "function") {
    throw new Error("cached summarizer requires describe() and summarize()");
  }
  const cacheIdentity = summarizer.describe();
  const statistics = { hits: 0, misses: 0, invalid: 0, writes: 0 };
  function keyFor(chunk) {
    return fingerprint({
      schema: "transcript-rag-representation-cache-key/v1",
      parentTextHash: chunk.textHash,
      representationKind: "structured-summary",
      generator: cacheIdentity,
    });
  }
  return {
    name: "cached-structured-summary-v1",
    describe: () => ({ ...cacheIdentity, cacheSchema: "transcript-rag-representation-cache/v1" }),
    stats: () => ({ ...statistics }),
    summarize(chunk) {
      const cacheKey = keyFor(chunk);
      const digest = cacheKey.replace(/^sha256:/, "");
      const file = path.join(root, digest.slice(0, 2), `${digest}.json`);
      if (fs.existsSync(file)) {
        try {
          const cached = JSON.parse(fs.readFileSync(file, "utf8"));
          if (cached.schema !== "transcript-rag-representation-cache/v1" || cached.cacheKey !== cacheKey) {
            throw new Error("cache identity mismatch");
          }
          const summary = validateSummary(cached.summary);
          statistics.hits += 1;
          return summary;
        } catch (error) {
          statistics.invalid += 1;
        }
      }
      statistics.misses += 1;
      const summary = validateSummary(summarizer.summarize(chunk));
      writeJsonAtomic(file, {
        schema: "transcript-rag-representation-cache/v1",
        cacheKey,
        parentTextHash: chunk.textHash,
        generator: cacheIdentity,
        summary,
      });
      statistics.writes += 1;
      return summary;
    },
  };
}

function generatedRepresentations(summarizer, options) {
  if (!summarizer || typeof summarizer.summarize !== "function" || typeof summarizer.describe !== "function") {
    throw new Error("generated representations require a summarizer with describe() and summarize()");
  }
  const includeSummary = options?.summary !== false;
  const includeQuestions = options?.questions !== false;
  return {
    name: "generated-representations-v1",
    describe: () => ({ name: "generated-representations-v1", includeSummary, includeQuestions, generator: summarizer.describe() }),
    generate(chunks) {
      const records = [];
      for (const chunk of chunks) {
        const summary = validateSummary(summarizer.summarize(chunk));
        const generator = { ...summarizer.describe(), outputSchema: summary.schema };
        if (includeSummary) records.push(makeRepresentation(chunk, "summary", 0, renderSummary(summary), generator));
        if (includeQuestions) summary.questions.forEach((question, index) => {
          records.push(makeRepresentation(chunk, "question", index, question, generator));
        });
      }
      return records;
    },
  };
}

function composeRepresentations(...strategies) {
  if (strategies.length === 0) throw new Error("compose representations requires at least one strategy");
  return {
    name: "compose-representations-v2",
    describe: () => ({ name: "compose-representations-v2", strategies: strategies.map(item => item.describe()) }),
    generate: chunks => strategies.flatMap(strategy => strategy.generate(chunks)),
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
    name: "memory-representations-v2",
    describe: () => ({ name: "memory-representations-v2", metric: "cosine" }),
    build: (chunks, representations, embedder) => {
      const vectors = embedder.embedBatch(representations.map(item => item.text));
      const chunksByKey = new Map(chunks.map(chunk => [chunk.key, chunk]));
      return {
        count: () => representations.length,
        searchChannel: (query, options) => {
          const limit = Number(options?.limit || 5);
          requirePositiveInteger(limit, "search limit");
          const kind = String(options?.kind || "raw");
          const queryVector = embedder.embed(query);
          return representations
            .map((representation, i) => ({ representation, vector: vectors[i] }))
            .filter(item => item.representation.kind === kind)
            .map(item => ({ ...item.representation, score: cosine(queryVector, item.vector) }))
            .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
            .slice(0, limit);
        },
        hydrate: parentChunkKey => chunksByKey.get(parentChunkKey) || null,
      };
    },
  };
}

function parentRrf(options) {
  const channels = Array.from(options?.channels || ["raw.vector"]);
  const rankConstant = Number(options?.rankConstant || 60);
  const collapse = String(options?.collapse || "chunk");
  requirePositiveInteger(rankConstant, "rankConstant");
  if (collapse !== "chunk" && collapse !== "unit") throw new Error("collapse must be chunk or unit");
  const parsed = channels.map(value => {
    const [kind, mode] = String(value).split(".");
    if (!kind || !mode || mode !== "vector") throw new Error(`unsupported memory retrieval channel ${value}`);
    return { name: `${kind}.${mode}`, kind, mode };
  });
  return {
    name: "parent-rrf-v2",
    describe: () => ({ name: "parent-rrf-v2", channels, rankConstant, collapse, hydrate: "raw" }),
    bind(index) {
      return {
        search(query, searchOptions) {
          const limit = Number(searchOptions?.limit || 5);
          const overfetch = Number(searchOptions?.overfetch || Math.max(limit * 4, 20));
          requirePositiveInteger(limit, "search limit");
          requirePositiveInteger(overfetch, "search overfetch");
          const candidates = new Map();
          for (const channel of parsed) {
            const hits = index.searchChannel(query, { kind: channel.kind, mode: channel.mode, limit: overfetch });
            const seen = new Set();
            let parentRank = 0;
            for (const hit of hits) {
              const collapseKey = collapse === "unit" ? hit.parentUnitKey : hit.parentChunkKey;
              if (seen.has(collapseKey)) continue;
              seen.add(collapseKey);
              parentRank += 1;
              let candidate = candidates.get(collapseKey);
              if (!candidate) {
                candidate = { collapseKey, parentChunkKey: hit.parentChunkKey, parentUnitKey: hit.parentUnitKey, score: 0, components: {} };
                candidates.set(collapseKey, candidate);
              }
              candidate.score += 1 / (rankConstant + parentRank);
              candidate.components[channel.name] = {
                rank: parentRank,
                score: hit.score,
                representationKey: hit.key,
                representationKind: hit.kind,
                text: hit.text,
              };
            }
          }
          return Array.from(candidates.values())
            .sort((a, b) => b.score - a.score || a.collapseKey.localeCompare(b.collapseKey))
            .slice(0, limit)
            .map((candidate, index_) => {
              const evidence = index.hydrate(candidate.parentChunkKey);
              if (!evidence) throw new Error(`missing evidence chunk ${candidate.parentChunkKey}`);
              return { ...candidate, rank: index_ + 1, evidence };
            });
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
  componentDiagnostic(errors, "units", spec.units, ["describe", "apply"]);
  componentDiagnostic(errors, "chunks", spec.chunks, ["describe", "apply"]);
  componentDiagnostic(errors, "representations", spec.representations, ["describe", "generate"]);
  if (requireSearch) {
    componentDiagnostic(errors, "embedding", spec.embedding, ["model", "embed", "embedBatch"]);
    componentDiagnostic(errors, "storage", spec.storage, ["describe", "build"]);
    componentDiagnostic(errors, "retrieval", spec.retrieval, ["describe", "bind"]);
  } else {
    if (spec.embedding) componentDiagnostic(errors, "embedding", spec.embedding, ["model", "embed", "embedBatch"]);
    if (spec.storage) componentDiagnostic(errors, "storage", spec.storage, ["describe", "build"]);
    if (spec.retrieval) componentDiagnostic(errors, "retrieval", spec.retrieval, ["describe", "bind"]);
  }
  if (spec.embedding?.name === "deterministic-hash-smoke-only") {
    warnings.push({
      code: "non-semantic-embedder",
      path: "embedding",
      message: "the deterministic hash embedder tests plumbing but does not model semantic similarity",
    });
  }
  return { valid: errors.length === 0, errors, warnings };
}

function makePlan(spec, requireSearch) {
  const plan = {
    schema: "transcript-rag-plan/v2",
    source: spec.source.plan(),
    units: spec.units.describe(),
    chunks: spec.chunks.describe(),
    representations: spec.representations.describe(),
  };
  if (requireSearch || spec.embedding) plan.embedding = spec.embedding.model();
  if (requireSearch || spec.storage) plan.storage = spec.storage.describe();
  if (requireSearch || spec.retrieval) plan.retrieval = spec.retrieval.describe();
  return { ...plan, fingerprint: fingerprint(plan) };
}

function throwDiagnostics(diagnostics) {
  const error = new Error(diagnostics.errors.map(item => `${item.path}: ${item.message}`).join("; "));
  error.name = "PipelineValidationError";
  error.diagnostics = diagnostics;
  throw error;
}

function experiment() {
  const spec = { source: null, units: null, chunks: null, representations: null, embedding: null, storage: null, retrieval: null };
  const builder = {
    source(value) { spec.source = value; return builder; },
    units(value) { spec.units = value; return builder; },
    chunks(value) { spec.chunks = value; return builder; },
    representations(value) { spec.representations = value; return builder; },
    embedding(value) { spec.embedding = value; return builder; },
    storage(value) { spec.storage = value; return builder; },
    retrieval(value) { spec.retrieval = value; return builder; },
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
  const units = spec.units.apply(rows);
  const chunks = spec.chunks.apply(units);
  const representations = spec.representations.generate(chunks, { plan });
  const expectedParents = new Set(chunks.map(chunk => chunk.key));
  for (const representation of representations) {
    if (!expectedParents.has(representation.parentChunkKey)) throw new Error(`representation ${representation.key} has missing parent`);
  }
  const snapshot = {
    plan,
    diagnostics,
    source: spec.source.describe(),
    unitStrategy: spec.units.name,
    chunkStrategy: spec.chunks.describe(),
    representationStrategy: spec.representations.describe(),
    corpusFingerprint: fingerprint(rows),
    rowCount: rows.length,
    unitCount: units.length,
    chunkCount: chunks.length,
    representationCount: representations.length,
    units,
    chunks,
    representations,
  };
  if (!requireSearch) return { inspect: () => snapshot };
  const index = spec.storage.build(chunks, representations, spec.embedding);
  const searcher = spec.retrieval.bind(index);
  return {
    inspect: () => ({
      ...snapshot,
      embedding: spec.embedding.model(),
      storage: { ...spec.storage.describe(), count: index.count() },
      retrieval: spec.retrieval.describe(),
    }),
    search: (query, options) => searcher.search(query, options),
  };
}

module.exports = {
  experiment,
  sources: { minitraceFile, minitraceManifest, rows: rowsSource },
  units: { agentsViewRuns, turns: individualTurns },
  chunks: { gojaTextRecursive },
  representations: {
    cachedSummarizer,
    compose: composeRepresentations,
    fixtureSummarizer,
    geppettoSummarizer,
    generated: generatedRepresentations,
    parseStructuredSummaryResponse,
    raw: rawRepresentations,
    renderSummary,
    validateSummary,
  },
  embeddings: { hash: hashEmbedding, geppetto: geppettoEmbedding },
  storage: { memory: memoryIndex },
  retrieval: { parentRrf },
  utilities: { fingerprint, makeRepresentation, sha256, stableStringify, utf8ByteLength },
};
