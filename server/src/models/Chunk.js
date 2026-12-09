import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema({
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, default: null }, // null for the shared corpus
  source: { type: String, enum: ['corpus', 'upload'], required: true },
  docSlug: String,
  docTitle: String,
  heading: String,
  idx: Number,
  text: { type: String, required: true },
  // select:false keeps the 768 numbers out of every query unless we ask for them (retrieval does).
  embedding: { type: [Number], select: false },
});

chunkSchema.index({ source: 1, userId: 1 });

export default mongoose.model('Chunk', chunkSchema);