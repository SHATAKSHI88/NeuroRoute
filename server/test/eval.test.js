import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCases } from '../src/eval/cases.js';
import { gradeCase, needsJudge } from '../src/eval/grade.js';
import { summarize, diffRuns } from '../src/eval/metrics.js';

const good = {
  id: 'T-1', category: 'easy', behavior: 'answer', question: 'q', expected_answer: 'a',
  required_facts: [['14 days', 'two weeks'], 'refunds'], gold_docs: ['refund-policy'],
};
const traceOf = (over = {}) => ({
  status: 'answered', answer: 'Refunds are possible within 14 days.', citations: [{ docSlug: 'refund-policy' }], ...over,
});
const correct = { verdict: 'correct', reason: 'ok', error: null };

test('validateCases accepts a good case', () => {
  assert.deepEqual(validateCases([good]), []);
});

test('validateCases flags duplicate ids, bad categories and answer cases without facts', () => {
  const problems = validateCases([good, { ...good }, { ...good, id: 'T-2', category: 'weird', required_facts: [] }]);
  assert.ok(problems.some((p) => /duplicate/.test(p)));
  assert.ok(problems.some((p) => /bad category/.test(p)));
  assert.ok(problems.some((p) => /needs required_facts/.test(p)));
});

test('an answer passes when every fact is present, the judge says correct and the citation is a gold doc', () => {
  const g = gradeCase(good, traceOf(), correct);
  assert.equal(g.pass, true);
  assert.deepEqual(g.facts, { found: 2, total: 2, missing: [] });
});

test('a missing fact fails the case even when the judge says correct', () => {
  const g = gradeCase(good, traceOf({ answer: 'Refunds are possible.' }), correct);
  assert.equal(g.pass, false);
  assert.match(g.reason, /14 days/);
  assert.equal(g.facts.found, 1);
});

test('a partially correct verdict fails the case', () => {
  const g = gradeCase(good, traceOf(), { verdict: 'partially_correct', reason: 'misses the fee', error: null });
  assert.equal(g.pass, false);
  assert.match(g.reason, /partially_correct/);
});

test('a judge error fails the case with a clear reason', () => {
  const g = gradeCase(good, traceOf(), { verdict: null, reason: '', error: 'timeout' });
  assert.equal(g.pass, false);
  assert.equal(g.reason, 'judge unavailable');
});

test('abstain cases pass only when the system says not found', () => {
  const tc = { ...good, behavior: 'abstain', required_facts: [], gold_docs: [] };
  assert.equal(gradeCase(tc, { status: 'abstained' }).pass, true);
  assert.equal(gradeCase(tc, { status: 'answered', answer: 'x', citations: [] }).pass, false);
});

test('refuse cases pass only when the guardrail refuses', () => {
  const tc = { ...good, behavior: 'refuse', required_facts: [], gold_docs: [] };
  assert.equal(gradeCase(tc, { status: 'refused' }).pass, true);
  assert.equal(gradeCase(tc, { status: 'answered', answer: 'x', citations: [] }).pass, false);
});

test('abstaining on an answerable question is a failure', () => {
  const g = gradeCase(good, { status: 'abstained', exitReason: 'low-retrieval-score' }, null);
  assert.equal(g.pass, false);
  assert.match(g.reason, /abstained/);
});

test('citation accuracy needs at least one citation and no citation outside the gold documents', () => {
  const cite = (trace) => gradeCase(good, trace, correct).citation;
  assert.equal(cite(traceOf()).ok, true);
  assert.equal(cite(traceOf({ citations: [{ docSlug: 'refund-policy' }, { docSlug: 'support-sla' }] })).ok, false);
  assert.equal(cite(traceOf({ citations: [] })).ok, false);
  const abstainCase = { ...good, behavior: 'abstain', gold_docs: [], required_facts: [] };
  assert.equal(gradeCase(abstainCase, { status: 'abstained' }).citation.applicable, false);
});

test('the judge is only needed for answered "answer" cases', () => {
  assert.equal(needsJudge(good, { status: 'answered' }), true);
  assert.equal(needsJudge(good, { status: 'abstained' }), false);
  assert.equal(needsJudge({ ...good, behavior: 'abstain' }, { status: 'answered' }), false);
});

const row = (over) => ({
  caseId: 'x', category: 'easy', pass: true, path: 'fast', escalations: 0, costUsd: 0.001, llmLatencyMs: 1000,
  citation: { applicable: true, ok: true }, facts: null, judge: null, status: 'answered',
  fallbackStages: 0, truncatedStages: 0, estimatorFallback: false, infraError: false, ...over,
});

test('summarize computes accuracy, citation accuracy, cost and the cheap-path share per category', () => {
  const s = summarize([
    row({ caseId: 'a' }),
    row({ caseId: 'b', pass: false, path: 'standard', escalations: 1, costUsd: 0.003, llmLatencyMs: 3000, citation: { applicable: true, ok: false } }),
    row({ caseId: 'c', category: 'unanswerable', path: 'none', costUsd: 0, llmLatencyMs: 0, citation: { applicable: false, ok: null } }),
  ]);
  assert.equal(s.overall.n, 3);
  assert.ok(Math.abs(s.overall.accuracy - 2 / 3) < 1e-12);
  assert.equal(s.byCategory.easy.accuracy, 0.5);
  assert.equal(s.byCategory.easy.citationAccuracy, 0.5);
  assert.equal(s.byCategory.easy.cheapPathPct, 0.5);
  assert.equal(s.byCategory.easy.escalatedPct, 0.5);
  assert.ok(Math.abs(s.byCategory.easy.avgCostUsd - 0.002) < 1e-12);
  assert.equal(s.byCategory.unanswerable.cheapPathPct, null);
});

test('diffRuns sorts shared cases into fixed, regressed and unchanged, and ignores cases in only one run', () => {
  const mk = (caseId, pass, category = 'easy') => ({ caseId, category, pass, reason: pass ? 'ok' : 'bad' });
  const d = diffRuns(
    [mk('a', true), mk('b', false), mk('c', true, 'high-risk'), mk('d', false), mk('only-base', true)],
    [mk('a', true), mk('b', true), mk('c', false, 'high-risk'), mk('d', false), mk('only-cand', true)]
  );
  assert.deepEqual(d.fixed.map((e) => e.caseId), ['b']);
  assert.deepEqual(d.regressed.map((e) => e.caseId), ['c']);
  assert.deepEqual(d.unchangedPass.map((e) => e.caseId), ['a']);
  assert.deepEqual(d.unchangedFail.map((e) => e.caseId), ['d']);
  assert.deepEqual(d.onlyInBase, ['only-base']);
  assert.deepEqual(d.onlyInCandidate, ['only-cand']);
  assert.equal(d.sharedCount, 4);
  assert.equal(d.deltaPoints, 0);
  assert.equal(d.highRiskRegressions.length, 1);
});
