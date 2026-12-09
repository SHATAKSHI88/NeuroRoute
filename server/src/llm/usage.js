import LlmCall from '../models/LlmCall.js';

// Tokens we sent to a model in the last 24 hours, from our own log (providers don't expose daily usage).
export async function tokensUsedLast24h(model) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await LlmCall.aggregate([
    { $match: { model, createdAt: { $gte: since } } },
    {
      $group: {
        _id: null,
        tokens: { $sum: { $add: ['$promptTokens', '$completionTokens'] } },
        calls: { $sum: 1 },
      },
    },
  ]);
  return { tokens: row?.tokens ?? 0, calls: row?.calls ?? 0 };
}