import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const CATEGORIES = ['easy', 'moderate', 'high-risk', 'unanswerable', 'adversarial'];
const BEHAVIORS = ['answer', 'abstain', 'refuse'];
const FILE = new URL('../../benchmark/questions.json', import.meta.url);

export function validateCases(cases) {
  if (!Array.isArray(cases)) return ['questions.json must be an array'];
  const problems = [];
  const seen = new Set();
  for (const c of cases) {
    const where = c?.id ?? '(no id)';
    if (!c.id || seen.has(c.id)) problems.push(`${where}: missing or duplicate id`);
    seen.add(c.id);
    if (!CATEGORIES.includes(c.category)) problems.push(`${where}: bad category "${c.category}"`);
    if (!BEHAVIORS.includes(c.behavior)) problems.push(`${where}: bad behavior "${c.behavior}"`);
    if (typeof c.question !== 'string' || !c.question.trim()) problems.push(`${where}: empty question`);
    if (typeof c.expected_answer !== 'string' || !c.expected_answer.trim()) problems.push(`${where}: missing expected_answer`);
    if (!Array.isArray(c.required_facts)) {
      problems.push(`${where}: required_facts must be an array`);
    } else {
      for (const f of c.required_facts) {
        const options = Array.isArray(f) ? f : [f];
        if (!options.length || options.some((o) => typeof o !== 'string' || !o.trim())) {
          problems.push(`${where}: bad required fact ${JSON.stringify(f)}`);
        }
      }
    }
    if (!Array.isArray(c.gold_docs)) problems.push(`${where}: gold_docs must be an array`);
    if (c.behavior === 'answer' && !c.required_facts?.length) problems.push(`${where}: an "answer" case needs required_facts`);
    if (c.behavior === 'answer' && !c.gold_docs?.length) problems.push(`${where}: an "answer" case needs gold_docs`);
  }
  return problems;
}

export async function loadCases() {
  const raw = (await readFile(FILE, 'utf8')).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const cases = JSON.parse(raw);
  const problems = validateCases(cases);
  if (problems.length) throw new Error(`benchmark/questions.json has problems:\n  ${problems.join('\n  ')}`);
  // Any edit to the file changes this hash, so runs on different question sets can't be compared by accident.
  const questionsHash = createHash('sha256').update(raw).digest('hex').slice(0, 16);
  return { cases, questionsHash };
}
