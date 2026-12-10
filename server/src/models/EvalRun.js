import mongoose from 'mongoose';

const evalRunSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    mode: { type: String, enum: ['fixed', 'router'], required: true },
    // complete = every case graded cleanly. partial = errors or missing cases. subset = a --only run, never usable as a baseline.
    status: { type: String, enum: ['running', 'complete', 'partial', 'subset'], required: true },
    settingsVersion: String,
    settings: mongoose.Schema.Types.Mixed,
    settingsHash: String,
    corpusHash: String,
    questionsHash: String,
    caseIds: [String],
    caseCount: Number,
    subset: Boolean,
    devMode: Boolean,
    summary: mongoose.Schema.Types.Mixed,
    startedAt: Date,
    finishedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model('EvalRun', evalRunSchema);
