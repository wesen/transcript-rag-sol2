const bleve = require("bleve");

const STORED_FIELDS = [
  "text",
  "unitKey",
  "sessionId",
  "kind",
  "ordinalStart",
  "ordinalEnd",
  "anchorOrdinal",
  "contentHash",
];

function positiveInteger(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${name} must be a positive integer`);
  return parsed;
}

function makeMapping(dimensions) {
  const text = bleve.field().text().store(true).includeTermVectors(true).build();
  const keyword = bleve.field().keyword().store(true).build();
  const embedding = bleve.field()
    .vector(dimensions)
    .similarity("cosine")
    .optimizedFor("recall")
    .build();
  const document = bleve.docMapping()
    .dynamic(false)
    .field("text", text)
    .field("unitKey", keyword)
    .field("sessionId", keyword)
    .field("kind", keyword)
    .field("ordinalStart", keyword)
    .field("ordinalEnd", keyword)
    .field("anchorOrdinal", keyword)
    .field("contentHash", keyword)
    .field("embedding", embedding)
    .build();
  return bleve.mapping().defaultMapping(document).build();
}

function normalizeHit(hit, rank) {
  const fields = hit.fields || {};
  return {
    rank,
    score: Number(hit.score),
    chunkKey: String(hit.id),
    unitKey: String(fields.unitKey),
    sessionId: String(fields.sessionId),
    kind: String(fields.kind),
    text: String(fields.text),
    contentHash: String(fields.contentHash),
    citation: {
      sessionId: String(fields.sessionId),
      ordinalStart: Number(fields.ordinalStart),
      ordinalEnd: Number(fields.ordinalEnd),
      anchorOrdinal: Number(fields.anchorOrdinal),
    },
  };
}

function collapseByUnit(hits) {
  const seen = new Set();
  const units = [];
  for (const hit of hits) {
    if (seen.has(hit.unitKey)) continue;
    seen.add(hit.unitKey);
    units.push(hit);
  }
  return units;
}

function fuseUnitRrf(lexicalHits, semanticHits, options) {
  const rankConstant = positiveInteger(options?.rankConstant || 60, "RRF rank constant");
  const limit = positiveInteger(options?.limit || 5, "search limit");
  const candidates = new Map();
  const add = (name, hits) => {
    for (const hit of collapseByUnit(hits)) {
      let candidate = candidates.get(hit.unitKey);
      if (!candidate) {
        candidate = { unitKey: hit.unitKey, score: 0, components: {}, representatives: {} };
        candidates.set(hit.unitKey, candidate);
      }
      candidate.score += 1 / (rankConstant + hit.rank);
      candidate.components[name] = { rank: hit.rank, score: hit.score, chunkKey: hit.chunkKey };
      candidate.representatives[name] = hit;
    }
  };
  add("lexical", lexicalHits);
  add("semantic", semanticHits);

  return Array.from(candidates.values())
    .map(candidate => {
      const lexical = candidate.representatives.lexical;
      const semantic = candidate.representatives.semantic;
      const representative = !lexical ? semantic
        : !semantic ? lexical
          : lexical.rank <= semantic.rank ? lexical : semantic;
      return {
        ...representative,
        score: candidate.score,
        components: candidate.components,
      };
    })
    .sort((left, right) => right.score - left.score || left.unitKey.localeCompare(right.unitKey))
    .slice(0, limit)
    .map((hit, index) => ({ ...hit, rank: index + 1 }));
}

function validateOptions(options) {
  if (!bleve.vectorSupport) {
    throw new Error("Bleve transcript index requires an xgoja binary built with the vectors tag and FAISS");
  }
  const embedder = options?.embedder;
  if (!embedder || typeof embedder.embed !== "function" || typeof embedder.embedBatch !== "function") {
    throw new Error("Bleve transcript index requires an embedder with embed() and embedBatch()");
  }
  const model = embedder.model();
  const dimensions = positiveInteger(model.dimensions, "embedding dimensions");
  const path = String(options?.path || "");
  if (!path) throw new Error("Bleve transcript index requires an explicit persistent index path");
  return { embedder, dimensions, path };
}

function wrap(index, options) {
  const { embedder, dimensions, path } = options;
  const execute = request => index.search(request).hits.map((hit, offset) => normalizeHit(hit, offset + 1));
  const lexical = (query, window) => execute(bleve.search()
    .query(bleve.match(query).field("text"))
    .fields(STORED_FIELDS)
    .size(window)
    .build());
  const semantic = (query, window) => execute(bleve.search()
    .query(bleve.matchNone())
    .knnOperator("or")
    .knn("embedding", embedder.embed(query), window, 1.0)
    .fields(STORED_FIELDS)
    .size(window)
    .build());
  const nativeRrf = (query, window, rankConstant) => execute(bleve.search()
    .query(bleve.match(query).field("text"))
    .knn("embedding", embedder.embed(query), window, 1.0)
    .score("rrf")
    .scoreRankConstant(rankConstant)
    .scoreWindowSize(window)
    .fields(STORED_FIELDS)
    .size(window)
    .build());

  return {
    describe: () => ({
      name: "bleve-transcript-v1",
      storage: "scorch",
      path,
      dimensions,
      metric: "cosine",
      indexedChunks: index.docCount(),
    }),
    indexChunks(chunks) {
      const vectors = embedder.embedBatch(chunks.map(chunk => chunk.content));
      const batch = index.newBatch();
      chunks.forEach((chunk, offset) => {
        batch.index(chunk.key, {
          text: chunk.content,
          unitKey: chunk.unitKey,
          sessionId: chunk.sessionId,
          kind: chunk.kind,
          ordinalStart: String(chunk.ordinalStart),
          ordinalEnd: String(chunk.ordinalEnd),
          anchorOrdinal: String(chunk.anchorOrdinal),
          contentHash: chunk.contentHash,
          embedding: vectors[offset],
        });
      });
      batch.execute();
      return { submitted: chunks.length, indexedChunks: index.docCount() };
    },
    search(query, searchOptions) {
      const mode = String(searchOptions?.mode || "unit-rrf");
      const limit = positiveInteger(searchOptions?.limit || 5, "search limit");
      const rankConstant = positiveInteger(searchOptions?.rankConstant || 60, "RRF rank constant");
      const requestedWindow = positiveInteger(searchOptions?.overfetch || Math.max(limit * 4, 200), "overfetch window");
      const documentCount = index.docCount();
      const window = Math.min(Math.max(limit, requestedWindow), documentCount);
      if (window === 0) return { mode, limit, overfetch: 0, rankConstant, hits: [] };

      if (mode === "lexical") {
        return {
          mode,
          limit,
          overfetch: window,
          hits: collapseByUnit(lexical(query, window)).slice(0, limit).map((hit, index) => ({
            ...hit,
            rank: index + 1,
            components: { lexical: { rank: hit.rank, score: hit.score, chunkKey: hit.chunkKey } },
          })),
        };
      }
      if (mode === "semantic") {
        const semanticHits = semantic(query, window);
        if (documentCount > 0 && semanticHits.length === 0) {
          throw new Error("vector search returned no candidates; verify that the index uses persistent Scorch storage");
        }
        return {
          mode,
          limit,
          overfetch: window,
          hits: collapseByUnit(semanticHits).slice(0, limit).map((hit, index) => ({
            ...hit,
            rank: index + 1,
            components: { semantic: { rank: hit.rank, score: hit.score, chunkKey: hit.chunkKey } },
          })),
        };
      }
      if (mode === "native-rrf") {
        return {
          mode,
          limit,
          overfetch: window,
          rankConstant,
          hits: collapseByUnit(nativeRrf(query, window, rankConstant)).slice(0, limit).map((hit, index) => ({
            ...hit,
            rank: index + 1,
            components: { nativeRrf: { rank: hit.rank, score: hit.score, chunkKey: hit.chunkKey } },
          })),
        };
      }
      if (mode !== "unit-rrf") throw new Error(`unknown search mode ${mode}`);
      const lexicalHits = lexical(query, window);
      const semanticHits = semantic(query, window);
      if (documentCount > 0 && semanticHits.length === 0) {
        throw new Error("vector search returned no candidates; verify that the index uses persistent Scorch storage");
      }
      return {
        mode,
        limit,
        overfetch: window,
        rankConstant,
        componentCounts: { lexical: lexicalHits.length, semantic: semanticHits.length },
        hits: fuseUnitRrf(lexicalHits, semanticHits, { limit, rankConstant }),
      };
    },
    close: () => index.close(),
  };
}

function create(options) {
  const validated = validateOptions(options);
  const adapter = wrap(bleve.create(validated.path).mapping(makeMapping(validated.dimensions)).build(), validated);
  if (options?.chunks) adapter.indexChunks(options.chunks);
  return adapter;
}

function open(options) {
  const validated = validateOptions(options);
  return wrap(bleve.open(validated.path).build(), validated);
}

module.exports = { collapseByUnit, create, fuseUnitRrf, normalizeHit, open };
