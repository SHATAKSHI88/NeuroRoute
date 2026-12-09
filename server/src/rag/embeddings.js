import { createHash } from 'node:crypto';
import EmbeddingCache from '../models/EmbeddingCache.js';
import { acquire } from '../llm/limiter.js';
import { LlmError, isNetworkError } from '../llm/errors.js';
import { backoffMs, sleep } from '../llm/retry.js';

export const EMBED_MODEL = 'gemini-embedding-001';
export const EMBED_DIMS = 768;
const LIMITS = { rpm: 100, tpm: 30_000 }; // from your AI Studio limits table
const BATCH_SIZE = 16;
const MAX_RETRIES = 3;
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:batchEmbedContents`;

// Scale a vector to length 1, so cosine similarity becomes a plain dot product.
function normalize(vector) {
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0)) || 1;
  return vector.map((x) => x / norm);
}

async function embedBatch(texts, taskType) {
  const body = {
    requests: texts.map((text) => ({
      model: `models/${EMBED_MODEL}`,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: EMBED_DIMS,
    })),
  };
  const reserve = Math.ceil(texts.reduce((sum, t) => sum + t.length, 0) / 3.5);

  for (let attempt = 0; ; attempt++) {
    const reservation = await acquire(EMBED_MODEL, LIMITS, reserve);
    try {
      const res = await fetch(URL, {
        method: 'POST',
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw await LlmError.fromResponse(res);

      const data = await res.json();
      const vectors = (data.embeddings ?? []).map((e) => e.values);
      if (vectors.length !== texts.length) {
        throw new Error(`Expected ${texts.length} embeddings, got ${vectors.length}`);
      }
      // If Google ignores outputDimensionality we would silently store 3072-number vectors. Fail loudly instead.
      if (vectors.some((v) => v.length !== EMBED_DIMS)) {
        throw new Error(`Embedding length ${vectors[0].length}, expected ${EMBED_DIMS}`);
      }
      return vectors.map(normalize);
    } catch (e) {
      reservation.tokens = 0;
      if (!(e instanceof LlmError) && !isNetworkError(e)) throw e; // our own bugs surface immediately
      const err = e instanceof LlmError ? e : new LlmError(e.message, { retryable: true });
      if (!err.retryable || attempt >= MAX_RETRIES) throw err;
      await sleep(backoffMs(attempt, err.retryAfterMs));
    }
  }
}

const cacheKey = (text, taskType) =>
  createHash('sha256').update(`${EMBED_MODEL}|${EMBED_DIMS}|${taskType}|${text}`).digest('hex');

// Returns one normalised vector per text, in order.
// cache: true stores vectors in Mongo. We use it for queries and the shared corpus, never for private uploads.
export async function embedTexts(texts, { taskType = 'RETRIEVAL_DOCUMENT', cache = false } = {}) {
  const keys = texts.map((t) => cacheKey(t, taskType));
  const out = new Array(texts.length);
  let missing = texts.map((_, i) => i);

  if (cache) {
    const hits = await EmbeddingCache.find({ key: { $in: keys } }).lean();
    const byKey = new Map(hits.map((h) => [h.key, h.vector]));
    missing = [];
    keys.forEach((key, i) => {
      if (byKey.has(key)) out[i] = byKey.get(key);
      else missing.push(i);
    });
  }

  for (let start = 0; start < missing.length; start += BATCH_SIZE) {
    const idxs = missing.slice(start, start + BATCH_SIZE);
    const vectors = await embedBatch(idxs.map((i) => texts[i]), taskType);
    idxs.forEach((textIndex, n) => {
      out[textIndex] = vectors[n];
    });
    if (cache) {
      // A failed cache write must never lose embeddings we already paid for.
      await EmbeddingCache.insertMany(
        idxs.map((textIndex, n) => ({ key: keys[textIndex], vector: vectors[n] })),
        { ordered: false }
      ).catch(() => {});
    }
  }
  return out;
}