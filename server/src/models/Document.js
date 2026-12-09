import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true }, // null = shared sample corpus
    source: { type: String, enum: ['corpus', 'upload'], required: true },
    slug: String,       // stable id of a corpus document (its file name); benchmark gold labels use it
    title: { type: String, required: true },
    filename: String,
    chunkCount: Number,
    charCount: Number,
    corpusHash: String, // fingerprint of the whole corpus at ingest time
  },
  { timestamps: true }
);

export default mongoose.model('Document', documentSchema);