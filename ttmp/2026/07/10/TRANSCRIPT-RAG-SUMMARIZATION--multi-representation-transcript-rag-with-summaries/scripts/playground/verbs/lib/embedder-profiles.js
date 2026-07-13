const gp = require("geppetto");
const rag = require("./rag");

const DEFAULT_PROFILE = "ollama-nomic-embedding";
const DETERMINISTIC_PROFILE = "deterministic-hash-smoke-only";

function withIdentity(embedder, provider, profile) {
  const resolved = embedder.model();
  const model = {
    name: String(resolved.name || ""),
    dimensions: Number(resolved.dimensions),
    provider,
    profile,
  };
  if (!model.name) throw new Error(`embedding profile ${profile} resolved without a model name`);
  if (!Number.isInteger(model.dimensions) || model.dimensions <= 0) {
    throw new Error(`embedding profile ${profile} resolved invalid dimensions ${resolved.dimensions}`);
  }
  return {
    name: `${provider}:${profile}`,
    model: () => ({ ...model }),
    embed: text => embedder.embed(text),
    embedBatch: texts => embedder.embedBatch(texts),
  };
}

function create(profile) {
  const slug = String(profile || DEFAULT_PROFILE);
  if (slug === DETERMINISTIC_PROFILE) {
    return withIdentity(rag.embeddings.hash({ dimensions: 64 }), "deterministic", slug);
  }
  const settings = gp.inferenceProfiles.resolve(slug);
  return withIdentity(rag.embeddings.geppetto(settings), "geppetto", slug);
}

function fromSpec(spec) {
  if (!spec?.profile) throw new Error("generation embedder plan is missing its profile identity");
  const embedder = create(spec.profile);
  const actual = embedder.model();
  for (const field of ["name", "dimensions", "provider", "profile"]) {
    if (actual[field] !== spec[field]) {
      throw new Error(`embedding plan mismatch for ${field}: expected ${spec[field]}, resolved ${actual[field]}`);
    }
  }
  return embedder;
}

module.exports = { create, fromSpec, DEFAULT_PROFILE, DETERMINISTIC_PROFILE };
