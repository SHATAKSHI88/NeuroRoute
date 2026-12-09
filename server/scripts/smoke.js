import 'dotenv/config';
import mongoose from 'mongoose';

const GROQ_BASE = 'https://api.groq.com/openai/v1';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

function need(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Add it to server/.env`);
    process.exit(1);
  }
  return value;
}

// One failing check must not hide the others.
async function attempt(label, fn) {
  try {
    await fn();
  } catch (err) {
    console.error(`FAIL ${label}: ${err.message}`);
  }
}

async function listGroqModels() {
  const res = await fetch(`${GROQ_BASE}/models`, {
    headers: { Authorization: `Bearer ${need('GROQ_API_KEY')}` },
  });
  if (!res.ok) throw new Error(`Groq /models ${res.status}: ${await res.text()}`);
  const { data } = await res.json();
  return data.map((m) => m.id).sort();
}

async function listGeminiModels() {
  const res = await fetch(`${GEMINI_BASE}/models?pageSize=200`, {
    headers: { 'x-goog-api-key': need('GEMINI_API_KEY') },
  });
  if (!res.ok) throw new Error(`Gemini /models ${res.status}: ${await res.text()}`);
  const { models } = await res.json();
  return models.map((m) => ({
    name: m.name.replace('models/', ''),
    methods: m.supportedGenerationMethods || [],
  }));
}

async function pingGroq(model) {
  const body = {
    model,
    messages: [{ role: 'user', content: 'Reply with exactly one word: pong' }],
    temperature: 0,
    max_completion_tokens: 256, // reasoning models spend tokens "thinking" first
  };
  if (model.startsWith('openai/gpt-oss')) body.reasoning_effort = 'low';

  const start = performance.now();
  const res = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${need('GROQ_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const ms = Math.round(performance.now() - start);
  if (!res.ok) throw new Error(`${model} -> ${res.status}: ${await res.text()}`);

  const json = await res.json();
  const text = (json.choices?.[0]?.message?.content || '').trim();
  const u = json.usage || {};
  console.log(`OK   ${model} | ${ms} ms | "${text}" | tokens in/out ${u.prompt_tokens}/${u.completion_tokens}`);
  const h = (n) => res.headers.get(n);
  console.log('     requests/day limit:', h('x-ratelimit-limit-requests'),
    '| remaining:', h('x-ratelimit-remaining-requests'),
    '| daily reset in:', h('x-ratelimit-reset-requests'));
  console.log('     tokens/min limit:', h('x-ratelimit-limit-tokens'),
    '| remaining:', h('x-ratelimit-remaining-tokens'),
    '| minute reset in:', h('x-ratelimit-reset-tokens'));
}

async function pingGeminiChat(model) {
  const res = await fetch(`${GEMINI_BASE}/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': need('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with exactly one word: pong' }] }] }),
  });
  if (!res.ok) throw new Error(`${model} -> ${res.status}: ${await res.text()}`);
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  console.log(`OK   gemini chat ${model} | "${text}"`);
}

async function pingGeminiEmbed(model) {
  const res = await fetch(`${GEMINI_BASE}/models/${model}:embedContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': need('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: { parts: [{ text: 'refund policy' }] } }),
  });
  if (!res.ok) throw new Error(`${model} -> ${res.status}: ${await res.text()}`);
  const json = await res.json();
  console.log(`OK   gemini embed ${model} | vector length ${json.embedding?.values?.length}`);
}

async function pingMongo() {
  await mongoose.connect(need('MONGODB_URI'), { serverSelectionTimeoutMS: 8000 });
  await mongoose.connection.db.admin().ping();
  console.log('OK   MongoDB Atlas ping');
  await mongoose.disconnect();
}

const command = process.argv[2];

if (command === 'models') {
  await attempt('groq models', async () => {
    console.log('--- Groq models available to your key ---');
    (await listGroqModels()).forEach((id) => console.log(' ', id));
  });
  await attempt('gemini models', async () => {
    const all = await listGeminiModels();
    console.log('\n--- Gemini models that can generate text ---');
    all.filter((m) => m.methods.includes('generateContent')).forEach((m) => console.log(' ', m.name));
    console.log('\n--- Gemini models that can embed ---');
    all.filter((m) => m.methods.includes('embedContent')).forEach((m) => console.log(' ', m.name));
  });
} else if (command === 'ping') {
  const groqModels = (process.env.GROQ_PING_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const model of groqModels) await attempt(`groq ${model}`, () => pingGroq(model));
  if (process.env.GEMINI_CHAT_MODEL) await attempt('gemini chat', () => pingGeminiChat(process.env.GEMINI_CHAT_MODEL));
  else console.log('SKIP gemini chat (set GEMINI_CHAT_MODEL)');
  if (process.env.GEMINI_EMBED_MODEL) await attempt('gemini embed', () => pingGeminiEmbed(process.env.GEMINI_EMBED_MODEL));
  else console.log('SKIP gemini embed (set GEMINI_EMBED_MODEL)');
  await attempt('mongodb', pingMongo);
} else {
  console.log('Usage: node scripts/smoke.js models | ping');
}