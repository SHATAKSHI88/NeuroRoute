import { Router } from 'express';
import EvalRun from '../models/EvalRun.js';
import GateDecision from '../models/GateDecision.js';
import { requireAuth } from '../middleware/auth.js';
import { loadCases } from '../eval/cases.js';
import { evaluateGate } from '../eval/gate.js';
import { loadRun, getState } from '../eval/gateStore.js';
import { SLOTS } from '../llm/config.js';

const router = Router();
router.use(requireAuth);

const questionText = async () => new Map((await loadCases()).cases.map((c) => [c.id, c.question]));

// Adds the question text to each case entry so the pages can show it.
function withQuestions(diff, q) {
  const add = (list) => list.map((e) => ({ ...e, question: q.get(e.caseId) }));
  return { ...diff, fixed: add(diff.fixed), regressed: add(diff.regressed), unchangedPass: add(diff.unchangedPass), unchangedFail: add(diff.unchangedFail) };
}

router.get('/eval/runs', async (req, res) => {
  const runs = await EvalRun.find().sort({ createdAt: -1 })
    .select('name mode status settingsVersion caseCount subset devMode summary.overall createdAt').lean();
  res.json({ runs });
});

// Everything the Benchmark and Settings pages need.
router.get('/gate', async (req, res) => {
  const state = await getState();
  const decisions = await GateDecision.find().sort({ createdAt: -1 }).limit(10)
    .select('candidateRun baselineRun candidateVersion baselineVersion verdict createdAt').lean();
  if (!state) return res.json({ state: null, decisions, slots: SLOTS });

  const [baseline, fixed] = await Promise.all([loadRun(state.baselineRun), loadRun(state.fixedRun)]);
  const q = await questionText();
  const pick = (x) => x && { name: x.run.name, settingsVersion: x.run.settingsVersion, settings: x.run.settings, summary: x.run.summary, corpusHash: x.run.corpusHash };
  const slim = (r) => r && { pass: r.pass, path: r.path, costUsd: r.costUsd, reason: r.reason };
  const baseBy = new Map(baseline.results.map((r) => [r.caseId, r]));
  const fixedBy = new Map(fixed.results.map((r) => [r.caseId, r]));
  const cases = [...q.keys()].map((id) => ({
    caseId: id, question: q.get(id), category: (baseBy.get(id) ?? fixedBy.get(id))?.category,
    fixed: slim(fixedBy.get(id)), router: slim(baseBy.get(id)),
  }));
  res.json({ state, baseline: pick(baseline), fixed: pick(fixed), cases, decisions, slots: SLOTS });
});

// Read-only preview of what the gate would say about a candidate. It never changes the baseline.
router.get('/compare', async (req, res) => {
  const state = await getState();
  if (!state) return res.status(404).json({ error: 'The gate has not been initialised yet' });
  const name = String(req.query.candidate ?? '');
  const [baseline, candidate, fixed] = await Promise.all([loadRun(state.baselineRun), loadRun(name), loadRun(state.fixedRun)]);
  const decision = evaluateGate({ baseline, candidate, fixed });
  if (decision.diff) decision.diff = withQuestions(decision.diff, await questionText());
  res.json({ decision, baselineRun: state.baselineRun, candidateRun: name });
});

export default router;