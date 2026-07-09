const rag = require("./lib/rag");

__package__({
  name: "rag-tests",
  short: "Run deterministic contract tests for the transcript RAG JavaScript DSL",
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
    { session_id: "unicode/session", turn_index: 2, role: "assistant", content: "First answer." },
    { session_id: "unicode/session", turn_index: 3, role: "tool", content: "tool payload" },
    { session_id: "unicode/session", turn_index: 4, role: "assistant", content: "Then verify 🧪." },
  ];
  const builder = rag.pipeline()
    .source(rag.sources.rows(rows, { id: "selftest" }))
    .documents(rag.documents.agentsViewRuns())
    .chunker(rag.chunkers.runes({ size: 14, overlap: 3 }));
  const snapshot = builder.inspect();

  check("structured-validation", () => {
    const invalid = rag.pipeline().validate({ requireSearch: true });
    assert(!invalid.valid, "empty search pipeline unexpectedly validated");
    assert(invalid.errors.length === 5, `expected five missing-component errors, got ${invalid.errors.length}`);
    const valid = builder.validate();
    assert(valid.valid && valid.plan.fingerprint.startsWith("sha256:"), "valid pipeline lacked a fingerprint");
  });

  check("agentsview-unit-shape", () => {
    assert(snapshot.unitCount === 2, `expected two units, got ${snapshot.unitCount}`);
    assert(snapshot.units[1].members.length === 2, "tool row should not split or join the assistant run");
    assert(snapshot.units[1].content === "First answer.\n\nThen verify 🧪.", "assistant members were joined incorrectly");
    assert(snapshot.units[1].key.includes("unicode%2Fsession"), "session key part was not escaped");
  });

  check("member-rune-and-byte-offsets", () => {
    const assistant = snapshot.units[1];
    const second = assistant.members[1];
    assert(second.runeStart === Array.from("First answer.\n\n").length, "member rune start is wrong");
    assert(second.byteEnd === rag.utilities.utf8ByteLength(assistant.content), "member byte end is wrong");
    assert(second.byteEnd > second.runeEnd, "unicode test did not distinguish byte and rune offsets");
  });

  check("chunk-anchor-and-citation", () => {
    const assistantChunks = snapshot.chunks.filter(chunk => chunk.kind === "assistant-run");
    assert(assistantChunks.length >= 2, "fixture did not create overlapping assistant chunks");
    for (const chunk of assistantChunks) {
      assert(chunk.byteEnd >= chunk.runeEnd, "chunk byte offset is smaller than its rune offset");
      assert(chunk.memberOrdinals.includes(chunk.anchorOrdinal), "anchor is not an intersecting member");
      assert(chunk.citation.anchorOrdinal === chunk.anchorOrdinal, "citation anchor differs from chunk anchor");
      assert(chunk.contentHash.startsWith("sha256:"), "chunk lacks a content hash");
    }
  });

  check("strategy-is-pluggable", () => {
    const turns = rag.pipeline()
      .source(rag.sources.rows(rows))
      .documents(rag.documents.turns())
      .chunker(rag.chunkers.whole())
      .inspect();
    assert(turns.unitCount === 3, `expected three user/assistant turn units, got ${turns.unitCount}`);
    assert(turns.chunkCount === turns.unitCount, "whole-unit chunker should emit one chunk per unit");
    assert(turns.plan.fingerprint !== snapshot.plan.fingerprint, "strategy change did not alter plan fingerprint");
  });

  return {
    status: "pass",
    checks,
    planFingerprint: snapshot.plan.fingerprint,
    corpusFingerprint: snapshot.corpusFingerprint,
    unitCount: snapshot.unitCount,
    chunkCount: snapshot.chunkCount,
  };
}

__verb__("contractTests", {
  name: "contract-tests",
  short: "Validate fingerprints, diagnostics, identities, offsets, anchors, and strategies",
});
