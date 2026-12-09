import LlmCall from '../models/LlmCall.js';
import { MODELS, resolveSlot, costUsd } from './config.js';
import { callWithRetry } from './attempt.js';
import { cacheKey, tryParseJson } from './util.js';

function toResult(row, { cached, json, waitMs }) {
  const parsed = json ? tryParseJson(row.text) : null;
  return {
    text: row.text,
    data: parsed?.ok ? parsed.value : null, // parsed JSON when json:true
    model: row.model,
    requestedModel: row.requestedModel,
    fallbackUsed: row.fallbackUsed,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    costUsd: row.costUsd,
    latencyMs: row.latencyMs, // for cached results this is the ORIGINAL measured latency
    waitMs,                   // our own queueing and backoff time (0 when cached)
    retries: row.retries,
    truncated: row.truncated,
    cached,
  };
}

export async function callLLM({ slot, messages, json = false, maxTokens = 1024, cache = true }) {
  const cfg = resolveSlot(slot);
  // The key uses the model actually in use, so DEV_MODE results never pollute real ones.
  const key = cacheKey({ model: cfg.model, effort: cfg.effort, messages, json, maxTokens });

  if (cache) {
    const hit = await LlmCall.findOne({ cacheKey: key }).lean();
    if (hit) return toResult(hit, { cached: true, json, waitMs: 0 });
  }

  const startedAt = Date.now();
  let usedModel = cfg.model;
  let fallbackUsed = false;
  let out;
  try {
    out = await callWithRetry(cfg.model, { messages, json, maxTokens, effort: cfg.effort });
  } catch (err) {
    // Fall back only when the provider is struggling (429, 5xx, network), never for our own bad requests.
    if (!cfg.fallback || !err.retryable) throw err;
    usedModel = cfg.fallback;
    fallbackUsed = true;
    out = await callWithRetry(cfg.fallback, { messages, json, maxTokens, effort: null });
  }
  const totalMs = Date.now() - startedAt;

  const parsed = json ? tryParseJson(out.text) : { ok: true };
  const row = {
    slot,
    model: usedModel,
    requestedModel: cfg.model,
    provider: MODELS[usedModel].provider,
    fallbackUsed,
    promptTokens: out.promptTokens,
    completionTokens: out.completionTokens,
    costUsd: costUsd(usedModel, out.promptTokens, out.completionTokens),
    latencyMs: out.latencyMs,
    retries: out.retries,
    truncated: out.finishReason === 'length',
    text: out.text,
  };
  // Only replayable results enter the cache: never fallback answers, never unparsable JSON.
  if (!fallbackUsed && parsed.ok) row.cacheKey = key;

  try {
    await LlmCall.create(row);
  } catch (e) {
    // 11000 = duplicate key: another identical call finished first. Anything else must not lose the answer.
    if (e.code !== 11000) console.error('LlmCall log failed:', e.message);
  }

  if (!parsed.ok) {
    const err = new Error('Model did not return valid JSON');
    err.code = 'BAD_JSON';
    err.raw = out.text;
    throw err;
  }
  return toResult(row, { cached: false, json, waitMs: Math.max(0, totalMs - out.latencyMs) });
}