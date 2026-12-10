import mongoose from 'mongoose';

const { Mixed } = mongoose.Schema.Types;
const schema = new mongoose.Schema(
  {
    candidateRun: String, baselineRun: String, fixedRun: String,
    candidateVersion: String, baselineVersion: String,
    verdict: { type: String, enum: ['approved', 'blocked'] },
    rules: Mixed, diff: Mixed, summaries: Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model('GateDecision', schema);