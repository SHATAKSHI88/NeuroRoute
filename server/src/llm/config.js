// USD per 1M tokens. Groq prices were copied from Groq's models page in an earlier step:
// verify them there before quoting costs. They are list-price estimates, not bills.
// Gemini is on the free tier, so its cost is counted as 0 (its real price is not verified).
export const MODELS = {
  'openai/gpt-oss-20b':    { provider: 'groq',   rpm: 30, tpm: 8000,   priceIn: 0.17, priceOut: 0.36 },
  'openai/gpt-oss-120b':   { provider: 'groq',   rpm: 30, tpm: 8000,   priceIn: 0.33, priceOut: 0.71 },
  'qwen/qwen3.8-27b':      { provider: 'groq',   rpm: 30, tpm: 8000,   priceIn: 0.80, priceOut: 4.0 },
  'gemini-3.5-flash-lite': { provider: 'gemini', rpm: 15, tpm: 250000, priceIn: 0,    priceOut: 0 },
};

const GEMINI = 'gemini-3.5-flash-lite';

// A slot is a job in the pipeline. Phase 8 will let Settings change these.
export const SLOTS = {
  estimator: { model: 'openai/gpt-oss-20b',  effort: 'low',    fallback: GEMINI },
  fast:      { model: 'openai/gpt-oss-20b',  effort: 'low',    fallback: GEMINI },
  standard:  { model: 'openai/gpt-oss-120b', effort: 'low',    fallback: GEMINI },
  careful:   { model: 'openai/gpt-oss-120b', effort: 'medium', fallback: GEMINI },
  baseline:  { model: 'openai/gpt-oss-120b', effort: 'medium', fallback: GEMINI },
  verifier:  { model: 'qwen/qwen3.8-27b',    effort: null,     fallback: GEMINI },
  judge:     { model: GEMINI,                effort: null,     fallback: null },
};

// DEV_MODE sends every Groq slot to the cheap 20b model so development doesn't burn 120b tokens.
export function resolveSlot(slot) {
  const cfg = SLOTS[slot];
  if (!cfg) throw new Error(`Unknown slot: ${slot}`);
  if (process.env.DEV_MODE === 'true' && MODELS[cfg.model].provider === 'groq') {
    return { ...cfg, model: 'openai/gpt-oss-20b', effort: 'low' };
  }
  return cfg;
}

export function costUsd(model, promptTokens, completionTokens) {
  const m = MODELS[model];
  return (promptTokens * m.priceIn + completionTokens * m.priceOut) / 1_000_000;
}