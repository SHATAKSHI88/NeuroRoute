import 'dotenv/config';
import mongoose from 'mongoose';
import Chunk from '../src/models/Chunk.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001';
const stamp = Date.now(); // makes every text unique, so no server-side caching can help

const post = async (url, body) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 100)}`);
  return res.json();
};

async function timed(label, fn) {
  const t = performance.now();
  try {
    await fn();
    console.log(label.padEnd(36), `${Math.round(performance.now() - t)} ms`);
  } catch (e) {
    console.log(label.padEnd(36), 'FAILED', e.message);
  }
}

const one = (text) => ({ content: { parts: [{ text }] }, taskType: 'RETRIEVAL_QUERY', outputDimensionality: 768 });

for (let i = 1; i <= 3; i++) {
  await timed(`embedContent (single) #${i}`, () => post(`${BASE}:embedContent`, one(`timing ${stamp} single ${i}`)));
  await timed(`batchEmbedContents x1 #${i}`, () =>
    post(`${BASE}:batchEmbedContents`, { requests: [{ model: 'models/gemini-embedding-001', ...one(`timing ${stamp} batch ${i}`) }] }));
}

await mongoose.connect(process.env.MONGODB_URI);
for (let i = 1; i <= 2; i++) await timed(`load corpus chunks from Mongo #${i}`, () => Chunk.find({ source: 'corpus' }).select('+embedding').lean());
await mongoose.disconnect();
