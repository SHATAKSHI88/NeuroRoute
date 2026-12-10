import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  { key: { type: String, unique: true, default: 'main' }, baselineRun: String, fixedRun: String },
  { timestamps: true }
);

export default mongoose.model('GateState', schema);