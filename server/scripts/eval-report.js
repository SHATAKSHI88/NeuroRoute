import 'dotenv/config';
import mongoose from 'mongoose';
import EvalRun from '../src/models/EvalRun.js';
import EvalResult from '../src/models/EvalResult.js';
import { loadCases } from '../src/eval/cases.js';
import { formatRunReport, formatComparison, formatJudgeSample } from '../src/eval/report.js';

const args = process.argv.slice(2);
const names = args.filter((a) => !a.startsWith('--'));
const sample = args.find((a) => a.startsWith('--judge-sample='));
if (!names.length) {
  console.error('Usage: npm run eval:report -- <run> [<other run>] [--judge-sample=10]');
  process.exit(1);
}

async function load(name) {
  const run = await EvalRun.findOne({ name }).lean();
  if (!run) throw new Error(`No run named "${name}"`);
  return { run, results: await EvalResult.find({ runId: name }).lean() };
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const a = await load(names[0]);
  if (names[1]) {
    const b = await load(names[1]);
    console.log(formatComparison(a.run, a.results, b.run, b.results));
  } else {
    console.log(formatRunReport(a.run, a.results));
  }
  if (sample) {
    const { cases } = await loadCases();
    console.log(`\n${formatJudgeSample(a.results, Number(sample.split('=')[1]) || 10, new Map(cases.map((c) => [c.id, c])))}`);
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
