const bleve = require("bleve");
const rag = require("./lib/rag");

function vectorSearch(file, query, chunkSize, chunkOverlap, limit) {
  if (!bleve.vectorSupport) {
    throw new Error("vector-search requires an xgoja binary built with the vectors tag and FAISS");
  }

  const snapshot = rag.pipeline()
    .source(rag.sources.minitraceFile(file))
    .documents(rag.documents.agentsViewRuns())
    .chunker(rag.chunkers.runes({ size: chunkSize, overlap: chunkOverlap }))
    .inspect();
  const embedder = rag.embedders.hash({ dimensions: 64 });

  const text = bleve.field().text().store(true).includeTermVectors(true).build();
  const keyword = bleve.field().keyword().store(true).build();
  const embedding = bleve.field()
    .vector(embedder.model().dimensions)
    .similarity("cosine")
    .optimizedFor("recall")
    .build();
  const document = bleve.docMapping()
    .dynamic(false)
    .field("text", text)
    .field("unitKey", keyword)
    .field("sessionId", keyword)
    .field("embedding", embedding)
    .build();
  const mapping = bleve.mapping().defaultMapping(document).build();
  const index = bleve.memory().mapping(mapping).build();

  try {
    const batch = index.newBatch();
    for (const chunk of snapshot.chunks) {
      batch.index(chunk.key, {
        text: chunk.content,
        unitKey: chunk.unitKey,
        sessionId: chunk.sessionId,
        embedding: embedder.embed(chunk.content),
      });
    }
    batch.execute();

    const request = bleve.search()
      .query(bleve.match(query).field("text"))
      .knn("embedding", embedder.embed(query), Math.max(limit, 10), 1.0)
      .score("rrf")
      .scoreRankConstant(60)
      .scoreWindowSize(Math.max(limit, snapshot.chunks.length))
      .fields(["text", "unitKey", "sessionId"])
      .size(Math.max(limit, snapshot.chunks.length))
      .build();
    const result = index.search(request);

    const seenUnits = new Set();
    const hits = [];
    for (const hit of result.hits) {
      const unitKey = hit.fields.unitKey;
      if (seenUnits.has(unitKey)) continue;
      seenUnits.add(unitKey);
      hits.push({
        rank: hits.length + 1,
        chunkKey: hit.id,
        unitKey,
        sessionId: hit.fields.sessionId,
        score: hit.score,
        text: hit.fields.text,
      });
      if (hits.length >= limit) break;
    }
    return {
      vectorSupport: bleve.vectorSupport,
      fusion: "bleve-rrf-at-chunk-level-then-collapse-by-unit",
      embedder: embedder.model(),
      indexedChunks: index.docCount(),
      hits,
    };
  } finally {
    index.close();
  }
}

__verb__("vectorSearch", {
  name: "vector-search",
  short: "Run deterministic Bleve KNN plus full-text RRF over transcript chunks",
  fields: {
    file: { argument: true, help: "Path to a .minitrace.json session" },
    query: { argument: true, help: "Hybrid search query" },
    chunkSize: { type: "int", default: 120, help: "Maximum runes per chunk" },
    chunkOverlap: { type: "int", default: 18, help: "Overlapping runes between chunks" },
    limit: { type: "int", default: 3, help: "Maximum unit-collapsed hits" },
  },
});
