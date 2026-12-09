import { createHash } from 'node:crypto';

// Everything that can change the model's output is part of the key.
// The "v" field lets us invalidate the whole cache by bumping it.
export function cacheKey({ model, effort, messages, json, maxTokens }) {
  const payload = JSON.stringify({
    v: 1,
    model,
    effort: effort ?? null,
    messages,
    json: Boolean(json),
    maxTokens,
  });
  return createHash('sha256').update(payload).digest('hex');
}

// Rough estimate: about 3.5 characters per token, plus overhead for the chat template.
// Your ping showed about 70 tokens of overhead on gpt-oss, so +80 is safe.
export function estimatePromptTokens(messages) {
  const chars = messages.reduce((sum, m) => sum + m.content.length, 0);
  return Math.ceil(chars / 3.5) + 80;
}

// Models sometimes wrap JSON in ```json fences even when told not to.
export function tryParseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return { ok: true, value: JSON.parse(cleaned) };
  } catch {
    return { ok: false };
  }
}