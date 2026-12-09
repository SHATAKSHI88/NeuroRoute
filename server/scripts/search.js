import 'dotenv/config';
import mongoose from 'mongoose';
import { retrieve } from '../src/rag/retrieve.js';

const query = process.argv.slice(2).join(' ');
if (!query) {
  console.error('Usage: npm run search -- "your question"');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);
const results = await retrieve(query, { userId: null, k: 5 }); // shared corpus only
console.log(`\nQuery: ${query}\n`);
for (const r of results) {
  console.log(`${r.score.toFixed(3)}  ${r.docSlug} > ${r.heading}`);
  console.log(`       ${r.text.slice(0, 110).replace(/\n/g, ' ')}...`);
}
await mongoose.disconnect();