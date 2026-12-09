import mongoose from 'mongoose';

// One row per real API call. Rows that are safe to replay also carry a cacheKey,
// so this collection is both the usage log and the cache.
const llmCallSchema = new mongoose.Schema(
  {
    cacheKey: String,
    slot: String,
    model: String,          // model that actually answered
    requestedModel: String, // model the slot asked for (differs when a fallback answered)
    provider: String,
    fallbackUsed: Boolean,
    promptTokens: Number,
    completionTokens: Number,
    costUsd: Number,
    latencyMs: Number,      // service time of the successful call only
    retries: Number,
    truncated: Boolean,
    text: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Unique only among rows that have a cacheKey, so uncached rows (fallbacks) don't collide.
llmCallSchema.index(
  { cacheKey: 1 },
  { unique: true, partialFilterExpression: { cacheKey: { $type: 'string' } } }
);
llmCallSchema.index({ model: 1, createdAt: -1 });

export default mongoose.model('LlmCall', llmCallSchema);