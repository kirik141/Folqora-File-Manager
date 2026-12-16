// Pure vector-space ranking for the "by meaning" search mode.
// No Electron imports here, so the maths can be checked on its own.

export interface VectorDoc {
  key: string;
  tokens: string[];
}

export interface VectorIndex {
  docCount: number;
  idf: Map<string, number>;
  vectors: Map<string, Map<string, number>>;
  norms: Map<string, number>;
}

/**
 * Build TF-IDF vectors for all documents. A term that appears in few documents
 * gets a higher weight, so rare words decide the ranking more than common ones.
 */
export function buildTfIdf(docs: VectorDoc[]): VectorIndex {
  const df = new Map<string, number>();
  for (const doc of docs) {
    const seen = new Set(doc.tokens);
    for (const token of seen) df.set(token, (df.get(token) || 0) + 1);
  }

  const docCount = docs.length;
  const idf = new Map<string, number>();
  for (const [token, count] of df.entries()) {
    idf.set(token, Math.log((docCount + 1) / (count + 0.5)));
  }

  const vectors = new Map<string, Map<string, number>>();
  const norms = new Map<string, number>();
  for (const doc of docs) {
    const tf = new Map<string, number>();
    for (const token of doc.tokens) tf.set(token, (tf.get(token) || 0) + 1);
    const vector = new Map<string, number>();
    let sumSquares = 0;
    for (const [token, count] of tf.entries()) {
      const weight = (1 + Math.log(count)) * (idf.get(token) || 0);
      if (weight <= 0) continue;
      vector.set(token, weight);
      sumSquares += weight * weight;
    }
    vectors.set(doc.key, vector);
    norms.set(doc.key, Math.sqrt(sumSquares) || 1);
  }

  return { docCount, idf, vectors, norms };
}

export interface RankHit {
  key: string;
  score: number;
}

/**
 * Rank documents against the query with cosine similarity.
 * Returns hits sorted from the best match down.
 */
export function rankQuery(queryTokens: string[], index: VectorIndex, limit = 100): RankHit[] {
  if (queryTokens.length === 0 || index.docCount === 0) return [];

  const unique = Array.from(new Set(queryTokens));
  let querySum = 0;
  const queryVector = new Map<string, number>();
  for (const token of unique) {
    const weight = index.idf.get(token) || 0;
    if (weight <= 0) continue;
    queryVector.set(token, weight);
    querySum += weight * weight;
  }
  const queryNorm = Math.sqrt(querySum);
  if (queryNorm === 0 || queryVector.size === 0) return [];

  const hits: RankHit[] = [];
  for (const [key, vector] of index.vectors.entries()) {
    let dot = 0;
    for (const [token, weight] of queryVector.entries()) {
      const docWeight = vector.get(token);
      if (docWeight) dot += weight * docWeight;
    }
    if (dot <= 0) continue;
    const score = dot / (queryNorm * (index.norms.get(key) || 1));
    if (score > 0) hits.push({ key, score });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}
