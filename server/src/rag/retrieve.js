import Chunk from '../models/Chunk.js';
import { embedTexts } from './embeddings.js';

// Vectors have length 1, so cosine similarity is just the dot product.
export function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

// Rank stored chunks against a query vector.
// userId = null means "shared corpus only", which the benchmark uses so results never depend on someone's uploads.
export async function rankChunks(queryVector, { userId = null, k = 4 } = {}) {
  const filter = userId ? { $or: [{ source: 'corpus' }, { userId }] } : { source: 'corpus' };
  const rows = await Chunk.find(filter).select('+embedding').lean();
  return rows
    .map(({ embedding, ...chunk }) => ({ ...chunk, score: dot(queryVector, embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export async function retrieve(query, { userId = null, k = 4 } = {}) {
  const [vector] = await embedTexts([query], { taskType: 'RETRIEVAL_QUERY', cache: true });
  return rankChunks(vector, { userId, k });
}