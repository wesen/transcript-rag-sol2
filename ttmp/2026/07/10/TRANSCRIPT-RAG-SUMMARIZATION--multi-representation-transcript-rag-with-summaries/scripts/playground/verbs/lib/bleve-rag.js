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

function retrievalChannel(value) {
  const parts = String(value || "").split(".");
  if (parts.length !== 2) throw new Error(`retrieval channel must be <kind>.<mode>, got ${value}`);
  const kind = representationKind(parts[0]);
  const mode = parts[1];
  if (mode !== "lexical" && mode !== "vector") throw new Error(`unknown retrieval channel mode ${mode}`);
  return { name: `${kind}.${mode}`, kind, mode };
}

function retrievalOptions(options) {
  const channels = Array.from(options?.channels || []);
  if (channels.length === 0) throw new Error("retrieval requires at least one channel");
  const collapse = String(options?.collapse || "chunk");
  if (collapse !== "chunk" && collapse !== "unit") throw new Error("retrieval collapse must be chunk or unit");
  return {
    channels: channels.map(retrievalChannel),
    limit: positiveInteger(options?.limit || 5, "retrieval limit"),
    overfetch: positiveInteger(options?.overfetch || 20, "retrieval overfetch"),
    rankConstant: positiveInteger(options?.rankConstant || 60, "retrieval rank constant"),
    collapse,
  };
}

function sourceChunksByKey(chunks) {
  const result = new Map();
  for (const chunk of chunks || []) {
    if (!chunk?.key) throw new Error("source chunk is missing key");
    if (result.has(chunk.key)) throw new Error(`duplicate source chunk ${chunk.key}`);
    result.set(chunk.key, chunk);
  }
  return result;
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
  const chunksByKey = sourceChunksByKey(options?.chunks);
  const searchChannel = searchOptions => {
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
  };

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
    searchChannel,
    retrieve(query, options) {
      const request = retrievalOptions(options);
      const candidates = new Map();
      for (const channel of request.channels) {
        const hits = searchChannel({ ...channel, query, overfetch: request.overfetch });
        const seenParents = new Set();
        let parentRank = 0;
        for (const hit of hits) {
          const collapseKey = request.collapse === "unit" ? hit.parentUnitKey : hit.parentChunkKey;
          if (seenParents.has(collapseKey)) continue;
          seenParents.add(collapseKey);
          parentRank += 1;
          let candidate = candidates.get(collapseKey);
          if (!candidate) {
            candidate = {
              collapseKey,
              parentChunkKey: hit.parentChunkKey,
              parentUnitKey: hit.parentUnitKey,
              score: 0,
              components: {},
            };
            candidates.set(collapseKey, candidate);
          } else if (hit.parentChunkKey.localeCompare(candidate.parentChunkKey) < 0) {
            candidate.parentChunkKey = hit.parentChunkKey;
          }
          candidate.score += 1 / (request.rankConstant + parentRank);
          candidate.components[channel.name] = {
            rank: parentRank,
            score: hit.score,
            representationKey: hit.representationKey,
            representationKind: hit.representationKind,
            text: hit.text,
          };
        }
      }
      return Array.from(candidates.values())
        .sort((left, right) => right.score - left.score || left.collapseKey.localeCompare(right.collapseKey))
        .slice(0, request.limit)
        .map((candidate, offset) => {
          const evidence = chunksByKey.get(candidate.parentChunkKey);
          if (!evidence) throw new Error(`missing evidence chunk ${candidate.parentChunkKey}`);
          return { ...candidate, rank: offset + 1, evidence };
        });
    },
    close: () => index.close(),
  };
}

function create(options) {
  const validated = validateOptions(options);
  const adapter = wrap(bleve.create(validated.path).mapping(makeMapping(validated.dimensions)).build(), { ...validated, chunks: options?.chunks });
  if (options?.representations) adapter.indexRepresentations(options.representations);
  return adapter;
}

function open(options) {
  const validated = validateOptions(options);
  return wrap(bleve.open(validated.path).build(), { ...validated, chunks: options?.chunks });
}

module.exports = { create, indexDocument, normalizeHit, open, representationKind };
