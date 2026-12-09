export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Exponential backoff with jitter: attempt 0 waits 0.5-1 s, attempt 1 waits 1-2 s, attempt 2 waits 2-4 s...
// If the server told us how long to wait (retry-after), we obey it.
export function backoffMs(attempt, retryAfterMs = null) {
  if (retryAfterMs !== null) return retryAfterMs + Math.random() * 250;
  const cap = Math.min(30_000, 1000 * 2 ** attempt);
  return cap / 2 + Math.random() * (cap / 2);
}