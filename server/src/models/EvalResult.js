import mongoose from 'mongoose';

const { Mixed } = mongoose.Schema.Types;

const evalResultSchema = new mongoose.Schema(
  {
    runId: { type: String, required: true }, // the run's name
    caseId: { type: String, required: true },
    category: String,
    behavior: String,
    status: String,
    path: String,
    exitReason: String,
    pass: Boolean,
    reason: String,
    facts: Mixed,
    judge: Mixed,
    citation: Mixed,
    costUsd: Number,
    llmLatencyMs: Number,
    calls: Number,
    escalations: Number,
    fallbackStages: Number,
    truncatedStages: Number,
    estimatorFallback: Boolean,
    infraError: Boolean,
    trace: Mixed,
  },
  { timestamps: true }
);

evalResultSchema.index({ runId: 1, caseId: 1 }, { unique: true });

export default mongoose.model('EvalResult', evalResultSchema);
