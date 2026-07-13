const bleve = require("bleve");

const REPRESENTATION_KINDS = new Set(["raw", "summary", "question"]);
const STORED_FIELDS = [
  "text",
  "representationKind",
  "parentChunkKey",
  "parentUnitKey",
  "sessionId",
  "ordinalStart",
  "ordinalEnd",
  "anchorOrdinal",
  "textHash",
  "generatorFingerprint",
];

function positiveInteger(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${name} must be a positive integer`);
  return parsed;
}

function representationKind(value) {
  const kind = String(value || "");
  if (!REPRESENTATION_KINDS.has(kind)) throw new Error(`unknown representation kind ${kind}`);
  return kind;
}

function makeMapping(dimensions) {
  const text = bleve.field().text().store(true).includeTermVectors(true).build();
  const keyword = bleve.field().keyword().store(true).build();
  const embedding = bleve.field().vector(dimensions).similarity("cosine").optimizedFor("recall").build();
  const document = bleve.docMapping()
    .dynamic(false)
    .field("text", text)
    .field("representationKind", keyword)
    .field("parentChunkKey", keyword)
    .field("parentUnitKey", keyword)
    .field("sessionId", keyword)
    .field("ordinalStart", keyword)
    .field("ordinalEnd", keyword)
    .field("anchorOrdinal", keyword)
    .field("textHash", keyword)
    .field("generatorFingerprint", keyword)
    .field("embedding", embedding)
    .build();
  return bleve.mapping().defaultMapping(document).build();
}

function normalizeHit(hit, rank) {
  const fields = hit.fields || {};
  return {
    rank,
    score: Number(hit.score),
    representationKey: String(hit.id),
    representationKind: representationKind(fields.representationKind),
    parentChunkKey: String(fields.parentChunkKey),
    parentUnitKey: String(fields.parentUnitKey),
    sessionId: String(fields.sessionId),
    text: String(fields.text),
    textHash: String(fields.textHash),
    generatorFingerprint: String(fields.generatorFingerprint || ""),
    citation: {
      sessionId: String(fields.sessionId),
      ordinalStart: Number(fields.ordinalStart),
      ordinalEnd: Number(fields.ordinalEnd),
      anchorOrdinal: Number(fields.anchorOrdinal),
    },
  };
}

function validateOptions(options) {
  if (!bleve.vectorSupport) throw new Error("Bleve representation index requires an xgoja binary built with the vectors tag and FAISS");
  const embedder = options?.embedder;
  if (!embedder || typeof embedder.embed !== "function" || typeof embedder.embedBatch !== "function") {
    throw new Error("Bleve representation index requires an embedder with embed() and embedBatch()");
  }
  const dimensions = positiveInteger(embedder.model().dimensions, "embedding dimensions");
  const path = String(options?.path || "");
  if (!path) throw new Error("Bleve representation index requires an explicit persistent index path");
  return { embedder, dimensions, path };
}

function indexDocument(representation, vector) {
  if (!representation || representation.schema !== "transcript-rag-representation/v2") {
    throw new Error("index requires transcript-rag-representation/v2 records");
  }
  const kind = representationKind(representation.kind);
  const citation = representation.citation || {};
  if (!representation.key || !representation.parentChunkKey || !representation.parentUnitKey || !representation.textHash) {
    throw new Error("representation is missing key, parent keys, or text hash");
  }
  return {
    text: String(representation.text),
    representationKind: kind,
    parentChunkKey: String(representation.parentChunkKey),
    parentUnitKey: String(representation.parentUnitKey),
    sessionId: String(representation.sessionId),
    ordinalStart: String(citation.ordinalStart),
    ordinalEnd: String(citation.ordinalEnd),
    anchorOrdinal: String(citation.anchorOrdinal),
    textHash: String(representation.textHash),
    generatorFingerprint: String(representation.generator?.settingsFingerprint || ""),
    embedding: vector,
  };
}

function wrap(index, options) {
  const { embedder, dimensions, path } = options;
  const execute = request => index.search(request).hits.map((hit, offset) => normalizeHit(hit, offset + 1));
  const kindFilter = kind => bleve.term(representationKind(kind)).field("representationKind");

  return {
    describe: () => ({
      name: "bleve-representations-v2",
      mapping: "transcript-rag-representation-document/v2",
      storage: "scorch",
      path,
      dimensions,
      metric: "cosine",
      indexedRepresentations: index.docCount(),
    }),
    indexRepresentations(representations) {
      if (!Array.isArray(representations)) throw new Error("indexRepresentations requires an array");
      const vectors = embedder.embedBatch(representations.map(representation => String(representation.text)));
      if (!Array.isArray(vectors) || vectors.length !== representations.length) {
        throw new Error("embedBatch returned a vector count different from representation count");
      }
      const batch = index.newBatch();
      representations.forEach((representation, offset) => batch.index(String(representation.key), indexDocument(representation, vectors[offset])));
      batch.execute();
      return { submitted: representations.length, indexedRepresentations: index.docCount() };
    },
    searchChannel(searchOptions) {
      const kind = representationKind(searchOptions?.kind);
      const mode = String(searchOptions?.mode || "");
      const query = String(searchOptions?.query || "").trim();
      if (!query) throw new Error("channel search query is required");
      const requestedWindow = positiveInteger(searchOptions?.overfetch || 100, "channel overfetch");
      const window = Math.min(requestedWindow, index.docCount());
      if (window === 0) return [];
      const filter = kindFilter(kind);
      if (mode === "lexical") {
        return execute(bleve.search()
          .query(bleve.conjunction(bleve.match(query).field("text"), filter))
          .fields(STORED_FIELDS)
          .size(window)
          .build());
      }
      if (mode === "vector") {
        return execute(bleve.search()
          .query(bleve.matchNone())
          .knnWithFilter("embedding", embedder.embed(query), window, filter, 1.0)
          .fields(STORED_FIELDS)
          .size(window)
          .build());
      }
      throw new Error(`unknown representation channel mode ${mode}`);
    },
    close: () => index.close(),
  };
}

function create(options) {
  const validated = validateOptions(options);
  const adapter = wrap(bleve.create(validated.path).mapping(makeMapping(validated.dimensions)).build(), validated);
  if (options?.representations) adapter.indexRepresentations(options.representations);
  return adapter;
}

function open(options) {
  const validated = validateOptions(options);
  return wrap(bleve.open(validated.path).build(), validated);
}

module.exports = { create, indexDocument, normalizeHit, open, representationKind };
