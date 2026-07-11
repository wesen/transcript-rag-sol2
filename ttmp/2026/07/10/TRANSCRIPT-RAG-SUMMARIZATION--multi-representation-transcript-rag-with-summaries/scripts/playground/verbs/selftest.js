const rag = require("./lib/rag");
const fs = require("fs");
const path = require("path");

__package__({
  name: "rag-tests",
  short: "Run deterministic v2 contract tests for transcript representations",
});

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function contractTests() {
  const checks = [];
  const check = (name, fn) => {
    fn();
    checks.push({ name, status: "pass" });
  };

  check("sha256-known-vector", () => {
    assert(
      rag.utilities.sha256("abc") === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      "SHA-256 implementation does not match the standard abc vector",
    );
  });

  check("canonical-plan-fingerprint", () => {
    const left = rag.utilities.fingerprint({ z: 1, a: { y: 2, x: 3 } });
    const right = rag.utilities.fingerprint({ a: { x: 3, y: 2 }, z: 1 });
    assert(left === right, "object key insertion order changed the fingerprint");
  });

  const rows = [
    { session_id: "unicode/session", turn_index: 1, role: "user", content: "Explain café ☕" },
    { session_id: "unicode/session", turn_index: 2, role: "assistant", content: "The build failed in api.js.\n\nWe decided to update the vector mapping." },
    { session_id: "unicode/session", turn_index: 3, role: "tool", content: "tool payload" },
    { session_id: "unicode/session", turn_index: 4, role: "assistant", content: "Then run the verification 🧪." },
  ];
  const representations = rag.representations.compose(
    rag.representations.raw(),
    rag.representations.generated(rag.representations.fixtureSummarizer({ questionCount: 2 })),
  );
  const builder = rag.experiment()
    .source(rag.sources.rows(rows, { id: "selftest" }))
    .units(rag.units.agentsViewRuns())
    .chunks(rag.chunks.gojaTextRecursive({ maxRunes: 36, overlapSpans: 0 }))
    .representations(representations);
  const snapshot = builder.inspect();

  check("hard-cut-v2-validation", () => {
    const invalid = rag.experiment().validate({ requireSearch: true });
    assert(!invalid.valid, "empty search experiment unexpectedly validated");
    assert(invalid.errors.length === 7, `expected seven missing-component errors, got ${invalid.errors.length}`);
    const valid = builder.validate();
    assert(valid.valid, "complete inspect experiment did not validate");
    assert(valid.plan.schema === "transcript-rag-plan/v2", `unexpected schema ${valid.plan.schema}`);
    assert(typeof rag.pipeline === "undefined", "removed v1 pipeline export still exists");
  });

  check("agentsview-unit-shape", () => {
    assert(snapshot.unitCount === 2, `expected two units, got ${snapshot.unitCount}`);
    assert(snapshot.units[1].members.length === 2, "tool row should not split or join the assistant run");
    assert(snapshot.units[1].key.includes("unicode%2Fsession"), "session key part was not escaped");
  });

  check("goja-text-exact-ranges", () => {
    assert(snapshot.chunkStrategy.name === "goja-text-recursive-v1", "goja-text chunker was not planned");
    assert(snapshot.chunks.length > snapshot.units.length, "fixture did not exercise recursive splitting");
    for (const chunk of snapshot.chunks) {
      const unit = snapshot.units.find(item => item.key === chunk.unitKey);
      const byteSlice = rag.utilities.utf8ByteLength(Array.from(unit.content).slice(0, chunk.runeStart).join(""));
      assert(chunk.schema === "transcript-rag-source-chunk/v2", "source chunk schema is not v2");
      assert(Array.from(unit.content).slice(chunk.runeStart, chunk.runeEnd).join("") === chunk.text, "rune slice differs from chunk text");
      assert(byteSlice === chunk.byteStart, "byte start does not correspond to rune start");
      assert(chunk.textHash.startsWith("sha256:"), "source chunk lacks a text hash");
    }
  });

  check("representation-parent-and-shape", () => {
    const parents = new Set(snapshot.chunks.map(chunk => chunk.key));
    const counts = snapshot.representations.reduce((value, item) => {
      assert(parents.has(item.parentChunkKey), `missing parent ${item.parentChunkKey}`);
      assert(item.schema === "transcript-rag-representation/v2", "representation schema is not v2");
      assert(item.evidence === (item.kind === "raw"), "evidence flag differs from representation kind");
      value[item.kind] = (value[item.kind] || 0) + 1;
      return value;
    }, {});
    assert(counts.raw === snapshot.chunkCount, "expected one raw representation per chunk");
    assert(counts.summary === snapshot.chunkCount, "expected one summary representation per chunk");
    assert(counts.question === snapshot.chunkCount * 2, "expected two question representations per chunk");
  });

  check("summary-schema-rejection", () => {
    let failed = false;
    try {
      rag.representations.validateSummary({ schema: "wrong" });
    } catch (error) {
      failed = String(error).includes("transcript-rag-summary/v1");
    }
    assert(failed, "invalid summary schema was accepted");
  });

  check("summary-response-reasoning-and-fence-extraction", () => {
    const payload = JSON.stringify({
      schema: "transcript-rag-summary/v1",
      abstract: "The transcript made one decision.",
      decisions: ["Use persistent storage."],
      problems: [],
      actions: [],
      artifacts: [],
      questions: ["Which storage was selected?"],
      keywords: ["storage"],
    });
    const parsed = rag.representations.parseStructuredSummaryResponse(`<think>Reasoning that must not enter the summary.</think>\n\n\`\`\`json\n${payload}\n\`\`\``);
    assert(parsed.abstract === "The transcript made one decision.", "response extraction did not retain JSON payload");

    let failed = false;
    try {
      rag.representations.parseStructuredSummaryResponse("<think>unterminated");
    } catch (error) {
      failed = String(error).includes("unterminated <think>");
    }
    assert(failed, "unterminated reasoning block was accepted");
  });

  check("summary-cache-hit-invalidation-and-corruption", () => {
    const root = path.join("work", "summary-cache-selftest");
    fs.rmSync(root, { recursive: true, force: true });
    try {
      const chunk = snapshot.chunks[0];
      const first = rag.representations.cachedSummarizer(
        rag.representations.fixtureSummarizer({ questionCount: 2 }),
        { root },
      );
      first.summarize(chunk);
      first.summarize(chunk);
      assert(first.stats().misses === 1 && first.stats().hits === 1, "cache did not record one miss and one hit");
      const originalCacheFile = fs.readdirSync(root).flatMap(prefix =>
        fs.readdirSync(path.join(root, prefix)).map(file => path.join(root, prefix, file)))[0];

      const changed = rag.representations.cachedSummarizer(
        rag.representations.fixtureSummarizer({ questionCount: 3 }),
        { root },
      );
      changed.summarize(chunk);
      assert(changed.stats().misses === 1, "generator identity change did not invalidate the cache key");

      fs.writeFileSync(originalCacheFile, "not json\n");
      const reloaded = rag.representations.cachedSummarizer(
        rag.representations.fixtureSummarizer({ questionCount: 2 }),
        { root },
      );
      reloaded.summarize(chunk);
      assert(reloaded.stats().invalid === 1 && reloaded.stats().writes === 1, "corrupt cache entry was not regenerated");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  check("parent-rrf-hydrates-raw-evidence", () => {
    const built = rag.experiment()
      .source(rag.sources.rows(rows, { id: "search-selftest" }))
      .units(rag.units.agentsViewRuns())
      .chunks(rag.chunks.gojaTextRecursive({ maxRunes: 60, overlapSpans: 0 }))
      .representations(representations)
      .embedding(rag.embeddings.hash({ dimensions: 32 }))
      .storage(rag.storage.memory())
      .retrieval(rag.retrieval.parentRrf({
        channels: ["raw.vector", "summary.vector", "question.vector"],
        collapse: "chunk",
      }))
      .build();
    const hits = built.search("Which vector mapping decision was made?", { limit: 3 });
    assert(hits.length > 0, "search returned no hydrated results");
    for (const hit of hits) {
      assert(hit.evidence.schema === "transcript-rag-source-chunk/v2", "hit evidence is not a source chunk");
      assert(Object.keys(hit.components).length > 0, "hit lacks channel diagnostics");
    }
  });

  return {
    status: "pass",
    checks,
    planFingerprint: snapshot.plan.fingerprint,
    corpusFingerprint: snapshot.corpusFingerprint,
    unitCount: snapshot.unitCount,
    chunkCount: snapshot.chunkCount,
    representationCount: snapshot.representationCount,
  };
}

__verb__("contractTests", {
  name: "contract-tests",
  short: "Validate v2 plans, goja-text ranges, representations, fusion, and evidence hydration",
});
