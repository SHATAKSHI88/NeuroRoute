import { validateCases } from './cases.js';

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// One fact per line. "|" separates acceptable wordings: "2 hours | two hours".
export function parseFacts(raw) {
  return String(raw ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((line) => line.split('|').map((alt) => clean(alt, 100)).filter(Boolean).slice(0, 5))
    .filter((alts) => alts.length);
}

// Turns the form into a case in the questions.json format, or returns { error } in plain words.
export function buildRegressionCase({ question, body, knownSlugs }) {
  const behavior = body.behavior === 'abstain' ? 'abstain' : 'answer';
  const category = behavior === 'abstain' ? 'unanswerable' : String(body.category ?? '');
  const expected = clean(body.expected_answer, 1000);
  const facts = behavior === 'answer' ? parseFacts(body.facts) : [];
  const gold = behavior === 'answer'
    ? [...new Set((Array.isArray(body.gold_docs) ? body.gold_docs : []).map(String))].slice(0, 5)
    : [];

  if (!expected) return { error: 'Write the correct answer first.' };
  if (behavior === 'answer' && category === 'unanswerable') return { error: 'Pick a category for this question.' };
  if (behavior === 'answer' && !facts.length) return { error: 'Add at least one required fact.' };
  if (behavior === 'answer' && !gold.length) return { error: 'Tick the document(s) that contain the answer.' };
  if (gold.some((d) => !knownSlugs.has(d))) return { error: 'Benchmark cases can only point to documents in the sample handbook.' };

  const tc = { id: 'R-new', category, behavior, question, expected_answer: expected, required_facts: facts, gold_docs: gold };
  const problems = validateCases([tc]); // the same validator the benchmark loader uses
  if (problems.length) return { error: problems[0].replace(/^R-new: /, '') };
  return { case: tc };
}