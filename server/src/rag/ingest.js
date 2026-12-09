import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import { chunkDocument } from './chunker.js';
import { embedTexts } from './embeddings.js';

export async function ingestDocument({
  title, text, source, userId = null, slug = null, filename = null, corpusHash = null, cache = false,
}) {
  const pieces = chunkDocument({ title, text });
  if (!pieces.length) throw new Error('No text to index');

  // Embed first: if the embedding service fails, nothing has been written yet.
  const vectors = await embedTexts(pieces.map((p) => p.embedText), { taskType: 'RETRIEVAL_DOCUMENT', cache });

  const doc = await Document.create({
    userId, source, slug, title, filename, chunkCount: pieces.length, charCount: text.length, corpusHash,
  });
  try {
    await Chunk.insertMany(
      pieces.map((p, i) => ({
        docId: doc._id, userId, source, docSlug: slug, docTitle: title,
        heading: p.heading, idx: p.idx, text: p.text, embedding: vectors[i],
      }))
    );
  } catch (err) {
    await Chunk.deleteMany({ docId: doc._id });
    await Document.deleteOne({ _id: doc._id });
    throw err;
  }
  return doc;
}