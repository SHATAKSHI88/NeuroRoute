import { diffRuns, summarize } from './metrics.js';

export const GATE_LIMITS = { maxDropPoints: 3, maxBelowFixedPoints: 5 };

const EPS = 1e-9;
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const signed = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;

// baseline, candidate and fixed are each { run, results }, or null if that run does not exist.
export function evaluateGate({ baseline, candidate, fixed, limits = GATE_LIMITS }) {
  const problems = [];
  for (const [label, x] of Object.entries({ baseline, candidate, fixed })) {
    if (!x) {
      problems.push(`the ${label} run was not found`);
      continue;
    }
    if (x.run.status !== 'complete') problems.push(`the ${label} run "${x.run.name}" is ${x.run.status}, not complete`);
    if (x.run.devMode) problems.push(`the ${label} run "${x.run.name}" was made in DEV_MODE`);
  }
  if (problems.length) return { verdict: 'invalid', problems };

  if (baseline.run.mode !== 'router' || candidate.run.mode !== 'router') problems.push('baseline and candidate must be router runs');
  if (fixed.run.mode !== 'fixed') problems.push('the reference run must be a fixed run');
  if (candidate.run.name === baseline.run.name) problems.push('the candidate is already the baseline');
  for (const key of ['corpusHash', 'questionsHash']) {
    if (new Set([baseline.run[key], candidate.run[key], fixed.run[key]]).size > 1) problems.push(`the runs used different ${key}s`);
  }
  if (problems.length) return { verdict: 'invalid', problems };

  const vsBase = diffRuns(baseline.results, candidate.results);
  const vsFixed = diffRuns(fixed.results, candidate.results);
  const hrIds = vsBase.highRiskRegressions.map((e) => e.caseId).join(', ');
  const rules = [
    {
      id: 'drop',
      title: `Accuracy falls no more than ${limits.maxDropPoints} points below the baseline`,
      passed: -vsBase.deltaPoints <= limits.maxDropPoints + EPS,
      detail: `${pct(vsBase.baseAccuracy)} to ${pct(vsBase.candidateAccuracy)} (${signed(vsBase.deltaPoints)} points)`,
    },
    {
      id: 'high-risk',
      title: 'No high-risk case regresses',
      passed: vsBase.highRiskRegressions.length === 0,
      detail: hrIds ? `regressed: ${hrIds}` : 'none regressed',
    },
    {
      id: 'fixed-gap',
      title: `Accuracy stays within ${limits.maxBelowFixedPoints} points of the fixed pipeline`,
      passed: -vsFixed.deltaPoints <= limits.maxBelowFixedPoints + EPS,
      detail: `fixed ${pct(vsFixed.baseAccuracy)} vs candidate ${pct(vsFixed.candidateAccuracy)} (${signed(vsFixed.deltaPoints)} points)`,
    },
  ];
  return {
    verdict: rules.every((r) => r.passed) ? 'approved' : 'blocked',
    rules,
    diff: vsBase,
    summaries: { baseline: summarize(baseline.results), candidate: summarize(candidate.results), fixed: summarize(fixed.results) },
  };
}