export class LlmError extends Error {
  constructor(message, { status = null, retryAfterMs = null, retryable = false } = {}) {
    super(message);
    this.name = 'LlmError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.retryable = retryable;
  }

  static async fromResponse(res) {
    const body = await res.text().catch(() => '');
    const seconds = Number(res.headers.get('retry-after'));
    return new LlmError(`HTTP ${res.status}: ${body.slice(0, 300)}`, {
      status: res.status,
      retryAfterMs: seconds > 0 ? seconds * 1000 : null,
      retryable: res.status === 429 || res.status >= 500,
    });
  }
}

// Network problems are worth retrying. Other thrown errors are our own bugs and must surface.
export function isNetworkError(e) {
  return (
    e.name === 'TimeoutError' ||
    e.name === 'AbortError' ||
    (e instanceof TypeError && e.message.includes('fetch failed'))
  );
}