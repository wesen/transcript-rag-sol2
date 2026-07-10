const fs = require("fs");
const path = require("path");
const bleveRag = require("./bleve-rag");

const MANIFEST_SCHEMA = "transcript-rag-generation/v1";

function now() {
  return new Date().toISOString();
}

function digestPart(value) {
  const digest = String(value || "").replace(/^sha256:/, "");
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error(`expected a SHA-256 fingerprint, got ${value}`);
  return digest.slice(0, 16);
}

function generationId(planFingerprint, corpusFingerprint) {
  return `g-${digestPart(planFingerprint)}-${digestPart(corpusFingerprint)}`;
}

function layout(root, id) {
  const generations = path.join(root, "generations");
  const directory = id ? path.join(generations, id) : null;
  return {
    root,
    generations,
    current: path.join(root, "CURRENT"),
    directory,
    manifest: directory ? path.join(directory, "manifest.json") : null,
    index: directory ? path.join(directory, "index.bleve") : null,
  };
}

function atomicWrite(file, contents) {
  const temporary = `${file}.tmp-${Date.now()}`;
  fs.writeFileSync(temporary, contents, { mode: 0o644 });
  fs.renameSync(temporary, file);
}

function writeManifest(root, manifest) {
  const target = layout(root, manifest.generationId).manifest;
  manifest.updatedAt = now();
  atomicWrite(target, `${JSON.stringify(manifest, null, 2)}\n`);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function readManifest(root, id) {
  return readJson(layout(root, id).manifest);
}

function readCurrentId(root) {
  const file = layout(root).current;
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : null;
}

function transition(root, manifest, status, reason) {
  manifest.status = status;
  manifest.transitions.push({ status, at: now(), reason });
  writeManifest(root, manifest);
}

function assertCompatible(existing, options) {
  if (existing.schema !== MANIFEST_SCHEMA) throw new Error(`unsupported manifest schema ${existing.schema}`);
  if (existing.planFingerprint !== options.plan.fingerprint) {
    throw new Error(`generation ${existing.generationId} has a different plan fingerprint`);
  }
  if (existing.corpusFingerprint !== options.corpusFingerprint) {
    throw new Error(`generation ${existing.generationId} has a different corpus fingerprint`);
  }
}

function activate(root, manifest) {
  const previousId = readCurrentId(root);
  if (manifest.status !== "active") transition(root, manifest, "active", "validated index activated");
  atomicWrite(layout(root).current, `${manifest.generationId}\n`);
  if (previousId && previousId !== manifest.generationId) {
    const previous = readManifest(root, previousId);
    if (previous.status === "active") transition(root, previous, "retired", `superseded by ${manifest.generationId}`);
  }
  return previousId;
}

function build(options) {
  const root = String(options?.root || "");
  if (!root) throw new Error("generation root is required");
  const plan = options?.plan;
  if (!plan?.fingerprint) throw new Error("generation plan with fingerprint is required");
  const corpusFingerprint = String(options?.corpusFingerprint || "");
  const chunks = options?.chunks || [];
  const id = generationId(plan.fingerprint, corpusFingerprint);
  const files = layout(root, id);
  fs.mkdirSync(files.generations, { recursive: true });

  let manifest;
  let resumed = false;
  if (fs.existsSync(files.manifest)) {
    manifest = readManifest(root, id);
    assertCompatible(manifest, { plan, corpusFingerprint });
    if (manifest.status === "active" && readCurrentId(root) === id && manifest.counts.indexedChunks === chunks.length) {
      return { ...manifest, reused: true, resumed: false };
    }
    resumed = fs.existsSync(files.index);
    transition(root, manifest, "building", resumed ? "resuming idempotent chunk upsert" : "restarting missing index");
  } else {
    fs.mkdirSync(files.directory, { recursive: true });
    const createdAt = now();
    manifest = {
      schema: MANIFEST_SCHEMA,
      generationId: id,
      status: "building",
      createdAt,
      updatedAt: createdAt,
      plan,
      planFingerprint: plan.fingerprint,
      corpusFingerprint,
      index: { engine: "bleve-scorch-faiss", path: "index.bleve" },
      counts: {
        rows: Number(options?.rowCount || 0),
        units: Number(options?.unitCount || 0),
        chunks: chunks.length,
        indexedChunks: 0,
      },
      transitions: [{ status: "building", at: createdAt, reason: "generation created" }],
    };
    writeManifest(root, manifest);
  }

  let index;
  try {
    index = fs.existsSync(files.index)
      ? bleveRag.open({ path: files.index, embedder: options.embedder })
      : bleveRag.create({ path: files.index, embedder: options.embedder });
    const indexing = index.indexChunks(chunks);
    manifest.counts.indexedChunks = indexing.indexedChunks;
    manifest.validation = {
      expectedChunks: chunks.length,
      indexedChunks: indexing.indexedChunks,
      valid: indexing.indexedChunks === chunks.length,
      validatedAt: now(),
    };
    if (!manifest.validation.valid) {
      throw new Error(`index count mismatch: expected ${chunks.length}, got ${indexing.indexedChunks}`);
    }
    index.close();
    index = null;
    const previousId = activate(root, manifest);
    return { ...manifest, reused: false, resumed, previousGenerationId: previousId };
  } catch (error) {
    if (index) index.close();
    manifest.failure = { message: String(error), at: now() };
    transition(root, manifest, "failed", "index build or validation failed");
    throw error;
  }
}

function activeManifest(root) {
  const id = readCurrentId(root);
  if (!id) throw new Error(`no active generation under ${root}`);
  const manifest = readManifest(root, id);
  if (manifest.status !== "active") {
    throw new Error(`CURRENT points to ${id} with status ${manifest.status}`);
  }
  return manifest;
}

function openActive(options) {
  const manifest = activeManifest(options.root);
  const expectedDimensions = Number(manifest.plan.embedder.dimensions);
  const actualDimensions = Number(options.embedder.model().dimensions);
  if (expectedDimensions !== actualDimensions) {
    throw new Error(`active generation expects ${expectedDimensions} dimensions, embedder has ${actualDimensions}`);
  }
  const indexPath = layout(options.root, manifest.generationId).index;
  return { manifest, index: bleveRag.open({ path: indexPath, embedder: options.embedder }) };
}

function list(root) {
  const files = layout(root);
  if (!fs.existsSync(files.generations)) return { root, currentGenerationId: null, generations: [] };
  const generations = fs.readdirSync(files.generations)
    .sort()
    .filter(id => fs.existsSync(layout(root, id).manifest))
    .map(id => readManifest(root, id));
  return { root, currentGenerationId: readCurrentId(root), generations };
}

module.exports = { activeManifest, build, generationId, list, openActive };
