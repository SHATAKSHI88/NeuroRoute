import mongoose from 'mongoose';

const traceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    question: String,
    path: String,
    status: String,
    confidence: Number,
    data: mongoose.Schema.Types.Mixed, // the full trace object
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
traceSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('Trace', traceSchema);