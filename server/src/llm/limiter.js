import { sleep } from './retry.js';
import { LlmError } from './errors.js';

// Our token counts are estimates, so stay a little under the real quota.
export const SAFETY = 0.9;

const states = new Map();

function stateFor(model) {
  if (!states.has(model)) {
    states.set(model, { entries: [], tail: Promise.resolve(), blockedUntil: 0 });
  }
  return states.get(model);
}

// Reserve room for one request in the model's last-minute window. Resolves when it is safe to send.
// Callers are served one at a time, in order, so waiting callers cannot all wake up and overshoot.
// The returned entry lets the caller replace the reservation with the real token count afterwards.
export function acquire(model, limits, tokens, windowMs = 60_000) {
  const maxTokens = Math.floor(limits.tpm * SAFETY);
  const maxRequests = Math.max(1, Math.floor(limits.rpm * SAFETY));
  if (tokens > maxTokens) {
    return Promise.reject(
      new LlmError(`Request needs about ${tokens} tokens but ${model} allows ${maxTokens} per minute`)
    );
  }

  const s = stateFor(model);
  const entry = { t: 0, tokens };

  const ticket = s.tail.then(async () => {
    for (;;) {
      const now = Date.now();
      if (now < s.blockedUntil) {
        await sleep(s.blockedUntil - now);
        continue;
      }
      s.entries = s.entries.filter((e) => now - e.t < windowMs);
      const used = s.entries.reduce((sum, e) => sum + e.tokens, 0);
      if (s.entries.length < maxRequests && used + tokens <= maxTokens) {
        entry.t = now;
        s.entries.push(entry);
        return entry;
      }
      // Wait until the oldest entry leaves the window, then check again.
      await sleep(Math.max(50, s.entries[0].t + windowMs - now));
    }
  });
  s.tail = ticket.catch(() => {});
  return ticket;
}

// After a 429, hold back every caller of this model for a while.
export function penalize(model, ms) {
  const s = stateFor(model);
  s.blockedUntil = Math.max(s.blockedUntil, Date.now() + ms);
}