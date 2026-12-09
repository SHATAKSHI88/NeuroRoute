import { MODELS } from './config.js';
import { LlmError, isNetworkError } from './errors.js';
import { acquire, penalize } from './limiter.js';
import { backoffMs, sleep } from './retry.js';
import { estimatePromptTokens } from './util.js';
import { groqChat } from './providers/groq.js';
import { geminiChat } from './providers/gemini.js';

const MAX_RETRIES = 3;
const MAX_WAIT_MS = 60_000; // if a provider says "wait longer than this", treat the quota as gone
const ADAPTERS = { groq: groqChat, gemini: geminiChat };

// Calls one specific model, with pacing and retries. No cache and no fallback here.
export async function callWithRetry(model, { messages, json, maxTokens, effort }) {
  const info = MODELS[model];
  const adapter = ADAPTERS[info.provider];
  // Reserve prompt + the maximum reply, because providers count the requested size.
  const reserve = estimatePromptTokens(messages) + maxTokens;

  for (let attempt = 0; ; attempt++) {
    const reservation = await acquire(model, info, reserve);
    const startedAt = Date.now();
    try {
      const out = await adapter({ model, messages, json, maxTokens, effort });
      reservation.tokens = out.promptTokens + out.completionTokens; // replace the guess with the truth
      return { ...out, latencyMs: Date.now() - startedAt, retries: attempt };
    } catch (e) {
      reservation.tokens = 0; // a failed call used no tokens
      if (!(e instanceof LlmError) && !isNetworkError(e)) throw e;
      const err = e instanceof LlmError ? e : new LlmError(e.message, { retryable: true });

      if (!err.retryable || attempt >= MAX_RETRIES) throw err;
      if (err.retryAfterMs !== null && err.retryAfterMs > MAX_WAIT_MS) throw err;

      const delay = backoffMs(attempt, err.retryAfterMs);
      if (err.status === 429) penalize(model, delay); // rate limits affect every caller of this model
      await sleep(delay);
    }
  }
}