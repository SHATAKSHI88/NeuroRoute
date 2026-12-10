import { callLLM } from '../llm/gateway.js';
import { PATHS } from './settings.js';

const DIFFICULTY = ['easy', 'moderate', 'hard'];
const RISK = ['low', 'medium', 'high'];
const DEFAULT_ESTIMATE = { difficulty: 'moderate', risk: 'medium' }; // used when the estimator fails

const ESTIMATOR_PROMPT = `You rate a question about a company's internal documents so a router can decide how much effort to spend.
Reply with a JSON object and nothing else:
{"difficulty": "easy" or "moderate" or "hard", "risk": "low" or "medium" or "high"}
difficulty: easy = one fact from one place. moderate = combining a few facts, or picking the right plan or case. hard = several steps, calculations, or exceptions across documents.
risk: high = security incidents, legal matters, regulators, medical leave, or anything where a wrong answer could cause real harm. medium = money, deadlines or entitlements. low = everything else.`;

// Returns a clean { difficulty, risk } or null if the model's JSON is not usable.
export function normalizeEstimate(data) {
  const difficulty = String(data?.difficulty ?? '').toLowerCase();
  const risk = String(data?.risk ?? '').toLowerCase();
  if (!DIFFICULTY.includes(difficulty) || !RISK.includes(risk)) return null;
  return { difficulty, risk };
}

export async function estimate(question) {
  try {
    const call = await callLLM({
      slot: 'estimator',
      json: true,
      maxTokens: 400,
      messages: [
        { role: 'system', content: ESTIMATOR_PROMPT },
        { role: 'user', content: `Question: ${question}` },
      ],
    });
    const est = normalizeEstimate(call.data);
    return { estimate: est ?? DEFAULT_ESTIMATE, fallback: !est, call };
  } catch (e) {
    return { estimate: DEFAULT_ESTIMATE, fallback: true, call: null, error: e.message };
  }
}

// Rules first, then the estimator's opinion. Returns the starting path and why.
export function planPath(est, question, settings) {
  const q = question.toLowerCase();
  const keyword = settings.riskKeywords.find((k) => q.includes(k));
  if (keyword) return { path: 'careful', reason: `risk keyword "${keyword}"` };
  if (est.risk === 'high') return { path: 'careful', reason: 'estimator risk is high' };

  let level = DIFFICULTY.indexOf(est.difficulty); // 0 easy, 1 moderate, 2 hard
  let reason = `difficulty ${est.difficulty}`;
  if (est.risk === 'medium' && level < 1) {
    level = 1;
    reason += ', raised by medium risk';
  }
  return { path: PATHS[level], reason };
}