import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import Document from '../src/models/Document.js';
import Chunk from '../src/models/Chunk.js';
import { ingestDocument } from '../src/rag/ingest.js';

const dir = new URL('../corpus/', import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort();
if (!files.length) {
  console.error('No .md files found in server/corpus');
  process.exit(1);
}

const docs = [];
for (const file of files) {
  const raw = (await readFile(new URL(file, dir), 'utf8')).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = raw.match(/^#\s+(.+)$/m);
  if (!m) throw new Error(`${file} needs a "# Title" line`);
  docs.push({ slug: file.replace(/\.md$/, ''), title: m[1].trim(), text: raw.replace(m[0], '').trim(), raw });
}

// One fingerprint for the whole corpus. Benchmark runs will store it, so we can detect a changed corpus.
const corpusHash = createHash('sha256')
  .update(docs.map((d) => `${d.slug}\n${d.raw}`).join('\n---\n'))
  .digest('hex')
  .slice(0, 16);

await mongoose.connect(process.env.MONGODB_URI);
await Chunk.deleteMany({ source: 'corpus' });
await Document.deleteMany({ source: 'corpus' });

let total = 0;
for (const d of docs) {
  const doc = await ingestDocument({
    title: d.title, text: d.text, source: 'corpus', slug: d.slug, corpusHash, cache: true,
  });
  total += doc.chunkCount;
  console.log(`${d.slug.padEnd(24)} ${doc.chunkCount} chunks`);
}
console.log(`\n${docs.length} documents, ${total} chunks, corpusHash ${corpusHash}`);
await mongoose.disconnect();