import 'dotenv/config';
import mongoose from 'mongoose';
import LlmCall from '../src/models/LlmCall.js';
import { callLLM } from '../src/llm/gateway.js';
import { MODELS } from '../src/llm/config.js';
import { tokensUsedLast24h } from '../src/llm/usage.js';

const show = (label, r) =>
  console.log(label, {
    model: r.model, cached: r.cached, fallbackUsed: r.fallbackUsed, retries: r.retries,
    tokens: `${r.promptTokens}/${r.completionTokens}`, costUsd: r.costUsd.toFixed(6),
    latencyMs: r.latencyMs, waitMs: r.waitMs, text: r.text.slice(0, 40),
  });

await mongoose.connect(process.env.MONGODB_URI);
await LlmCall.init(); // make sure the unique cache index exists before we write

const stamp = Date.now(); // makes this run's prompts unique, so step 1 is a real call
const ping = [{ role: 'user', content: `Reply with exactly one word: pong (${stamp})` }];

console.log('\n1. Same call twice: the second must be cached with the same latencyMs');
show('  first :', await callLLM({ slot: 'fast', messages: ping, maxTokens: 200 }));
show('  second:', await callLLM({ slot: 'fast', messages: ping, maxTokens: 200 }));

console.log('\n2. JSON mode on every slot');
const jsonMsgs = [{ role: 'user', content: `Return a JSON object {"ok": true} and nothing else. (${stamp})` }];
for (const slot of ['estimator', 'standard', 'careful', 'verifier', 'judge']) {
  try {
    const r = await callLLM({ slot, messages: jsonMsgs, json: true, maxTokens: 400 });
    console.log(`  ${slot}: ${r.model} ->`, JSON.stringify(r.data), `(${r.completionTokens} output tokens)`);
  } catch (e) {
    console.log(`  ${slot}: FAILED -`, e.message);
  }
}

const realFetch = globalThis.fetch;
const isGroq = (url) => String(url).includes('api.groq.com');

console.log('\n3. Simulated 429 twice, then the real API answers (expect retries: 2)');
let n = 0;
globalThis.fetch = async (url, opts) =>
  isGroq(url) && n++ < 2
    ? new Response('{}', { status: 429, headers: { 'retry-after': '1' } })
    : realFetch(url, opts);
show('  result:', await callLLM({ slot: 'fast', messages: [{ role: 'user', content: `Say ok (${stamp}-a)` }], maxTokens: 200 }));

console.log('\n4. Simulated Groq outage (expect fallbackUsed: true, about 7 s of backoff first)');
globalThis.fetch = async (url, opts) =>
  isGroq(url) ? new Response('{}', { status: 503 }) : realFetch(url, opts);
show('  result:', await callLLM({ slot: 'fast', messages: [{ role: 'user', content: `Say ok (${stamp}-b)` }], maxTokens: 200 }));
globalThis.fetch = realFetch;

console.log('\n5. Usage in the last 24 h (from our call log)');
for (const m of Object.keys(MODELS)) console.log(' ', m, await tokensUsedLast24h(m));

await mongoose.disconnect();