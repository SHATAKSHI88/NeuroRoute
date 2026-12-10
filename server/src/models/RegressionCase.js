import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    traceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    caseId: { type: String, required: true }, // R-xxxxxx, never clashes with U-, E-, M- ids
    question: String,
    category: String,
    behavior: String,
    expected_answer: String,
    required_facts: mongoose.Schema.Types.Mixed,
    gold_docs: [String],
    observed: mongoose.Schema.Types.Mixed, // what the system actually said, kept for review
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
schema.index({ userId: 1, traceId: 1 }, { unique: true });

export default mongoose.model('RegressionCase', schema);