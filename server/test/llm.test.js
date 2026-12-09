import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey, tryParseJson } from '../src/llm/util.js';
import { backoffMs } from '../src/llm/retry.js';
import { acquire } from '../src/llm/limiter.js';
import { callWithRetry } from '../src/llm/attempt.js';

const base = {
  model: 'm', effort: 'low', json: false, maxTokens: 100,
  messages: [{ role: 'user', content: 'hi' }],
};
const call = { messages: base.messages, json: false, maxTokens: 50, effort: 'low' };
const okBody = JSON.stringify({
  choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 5, completion_tokens: 2 },
});

test('cacheKey is stable and sensitive to every input', () => {
  assert.equal(cacheKey(base), cacheKey({ ...base }));
  assert.notEqual(cacheKey(base), cacheKey({ ...base, model: 'other' }));
  assert.notEqual(cacheKey(base), cacheKey({ ...base, effort: 'high' }));
  assert.notEqual(cacheKey(base), cacheKey({ ...base, maxTokens: 200 }));
  assert.notEqual(cacheKey(base), cacheKey({ ...base, messages: [{ role: 'user', content: 'yo' }] }));
});

test('tryParseJson handles plain, fenced and invalid JSON', () => {
  assert.deepEqual(tryParseJson('{"a":1}'), { ok: true, value: { a: 1 } });
  assert.deepEqual(tryParseJson('```json\n{"a":1}\n```'), { ok: true, value: { a: 1 } });
  assert.equal(tryParseJson('not json').ok, false);
});

test('backoffMs obeys retry-after and stays inside its range', () => {
  const hinted = backoffMs(0, 2000);
  assert.ok(hinted >= 2000 && hinted <= 2250);
  for (let i = 0; i < 20; i++) {
    const d = backoffMs(2); // cap is 4000, so 2000..4000
    assert.ok(d >= 2000 && d <= 4000);
  }
});

test('limiter makes the third request wait for the window to clear', async () => {
  const limits = { rpm: 100, tpm: 100 }; // effective 90 tokens per window
  const t0 = Date.now();
  await acquire('test-model', limits, 40, 200);
  await acquire('test-model', limits, 40, 200);
  await acquire('test-model', limits, 40, 200); // 120 > 90, must wait about 200 ms
  assert.ok(Date.now() - t0 >= 150);
});

test('callWithRetry retries a 429 and then succeeds', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) return new Response('{}', { status: 429, headers: { 'retry-after': '0.05' } });
    return new Response(okBody, { status: 200 });
  };
  try {
    const out = await callWithRetry('openai/gpt-oss-20b', call);
    assert.equal(out.text, 'hi');
    assert.equal(out.retries, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('callWithRetry gives up immediately on a 400', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response('bad request', { status: 400 });
  };
  try {
    await assert.rejects(callWithRetry('openai/gpt-oss-20b', call), (e) => e.status === 400);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});