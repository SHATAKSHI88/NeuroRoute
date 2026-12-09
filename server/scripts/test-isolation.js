import 'dotenv/config';
import mongoose from 'mongoose';
import Document from '../src/models/Document.js';
import Chunk from '../src/models/Chunk.js';
import { rankChunks } from '../src/rag/retrieve.js';

await mongoose.connect(process.env.MONGODB_URI);

const userA = new mongoose.Types.ObjectId();
const userB = new mongoose.Types.ObjectId();
const vector = [1, 0, 0]; // a made-up 3-number "embedding"
const secret = 'isolation-test-secret';

const doc = await Document.create({ userId: userA, source: 'upload', title: 'ISOLATION TEST' });
await Chunk.create({
  docId: doc._id, userId: userA, source: 'upload', docTitle: 'ISOLATION TEST', idx: 0, text: secret, embedding: vector,
});

try {
  const sees = async (userId) => (await rankChunks(vector, { userId, k: 1000 })).some((c) => c.text === secret);
  const checks = {
    'owner sees their own chunk': (await sees(userA)) === true,
    'a different user does not': (await sees(userB)) === false,
    'corpus-only mode (benchmark) does not': (await sees(null)) === false,
  };
  for (const [label, ok] of Object.entries(checks)) {
    console.log(ok ? 'PASS' : 'FAIL', label);
    if (!ok) process.exitCode = 1;
  }
} finally {
  await Chunk.deleteMany({ docId: doc._id });
  await Document.deleteOne({ _id: doc._id });
  await mongoose.disconnect();
}