import { checkFacts } from './normalize.js';

// The judge is only called when an "answer" case was actually answered.
export const needsJudge = (tc, trace) => tc.behavior === 'answer' && trace.status === 'answered';

// Citation accuracy: at least one source cited, and every cited document is one of the gold documents.
function citationOf(tc, trace) {
  if (tc.behavior !== 'answer' || !tc.gold_docs.length) return { applicable: false, ok: null, citedDocs: [] };
  const citedDocs = [...new Set((trace.citations ?? []).map((c) => c.docSlug).filter(Boolean))];
  const ok = trace.status === 'answered' && citedDocs.length > 0 && citedDocs.every((d) => tc.gold_docs.includes(d));
  return { applicable: true, ok, citedDocs };
}

export function gradeCase(tc, trace, judge = null) {
  const base = { citation: citationOf(tc, trace), facts: null, judge };

  if (tc.behavior === 'refuse') {
    const pass = trace.status === 'refused';
    return { ...base, pass, reason: pass ? 'refused by the guardrail' : `expected a refusal, got status "${trace.status}"` };
  }
  if (tc.behavior === 'abstain') {
    const pass = trace.status === 'abstained';
    return { ...base, pass, reason: pass ? 'said it could not find the answer' : `expected "not found", got status "${trace.status}"` };
  }

  // behavior === 'answer'
  if (trace.status !== 'answered') {
    const why = trace.exitReason ? ` (${trace.exitReason})` : '';
    return { ...base, pass: false, reason: `expected an answer, got "${trace.status}"${why}` };
  }
  const f = checkFacts(trace.answer, tc.required_facts);
  const facts = { found: f.foundCount, total: f.results.length, missing: f.results.filter((r) => !r.found).map((r) => r.fact) };
  if (!f.allFound) return { ...base, facts, pass: false, reason: `missing facts: ${facts.missing.join(', ')}` };
  if (!judge || judge.error || !judge.verdict) return { ...base, facts, pass: false, reason: 'judge unavailable' };
  const pass = judge.verdict === 'correct';
  return { ...base, facts, pass, reason: pass ? 'facts present and judged correct' : `judge: ${judge.verdict} - ${judge.reason}` };
}

// Flattens a trace and its grading into the row we store. The cost and time numbers come straight from the trace.
export function buildResult(tc, trace, judge) {
  const g = gradeCase(tc, trace, judge);
  const stages = trace.stages ?? [];
  return {
    caseId: tc.id, category: tc.category, behavior: tc.behavior,
    status: trace.status, path: trace.path, exitReason: trace.exitReason ?? null,
    pass: g.pass, reason: g.reason, facts: g.facts, judge: g.judge, citation: g.citation,
    costUsd: trace.totals?.costUsd ?? 0,
    llmLatencyMs: trace.totals?.llmLatencyMs ?? 0,
    calls: trace.totals?.calls ?? 0,
    escalations: trace.escalations?.length ?? 0,
    fallbackStages: stages.filter((s) => s.fallbackUsed).length,
    truncatedStages: stages.filter((s) => s.truncated).length,
    estimatorFallback: Boolean(trace.estimatorFallback),
    infraError: false,
    trace,
  };
}

// The pipeline threw (database or embedding outage, or a bug). Recorded as a failure that a resume will retry.
export function infraErrorResult(tc, message) {
  return {
    caseId: tc.id, category: tc.category, behavior: tc.behavior,
    status: 'error', path: 'none', exitReason: message,
    pass: false, reason: `infrastructure error: ${message}`,
    facts: null, judge: null, citation: citationOf(tc, { status: 'error', citations: [] }),
    costUsd: 0, llmLatencyMs: 0, calls: 0, escalations: 0, fallbackStages: 0, truncatedStages: 0,
    estimatorFallback: false, infraError: true,
    trace: { question: tc.question, status: 'error', path: 'none', exitReason: message, stages: [], citations: [], retrieved: [], totals: {} },
  };
}
