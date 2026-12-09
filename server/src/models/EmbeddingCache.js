import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  vector: [Number],
});

export default mongoose.model('EmbeddingCache', schema);