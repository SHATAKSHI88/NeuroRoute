import 'dotenv/config';
import { writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import RegressionCase from '../src/models/RegressionCase.js';
import { validateCases } from '../src/eval/cases.js';

const OUT = new URL('../benchmark/regression-candidates.json', import.meta.url); // never questions.json

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const rows = await RegressionCase.find().sort({ createdAt: 1 }).lean();
  const cases = rows.map((r) => ({
    id: r.caseId, category: r.category, behavior: r.behavior, question: r.question,
    expected_answer: r.expected_answer, required_facts: r.required_facts, gold_docs: r.gold_docs,
    notes: { savedAt: r.createdAt, observedStatus: r.observed?.status, observedPath: r.observed?.path, observedAnswer: r.observed?.answer },
  }));
  const problems = validateCases(cases);
  await writeFile(OUT, `${JSON.stringify(cases, null, 2)}\n`);
  console.log(`Wrote ${cases.length} candidate cases to benchmark/regression-candidates.json`);
  if (problems.length) console.log(`Problems:\n  ${problems.join('\n  ')}`);
  console.log('These are user-submitted: review each against the corpus. benchmark/questions.json was not touched.');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}