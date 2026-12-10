export const CATEGORY_ORDER = ['easy', 'moderate', 'high-risk', 'unanswerable', 'adversarial'];
const ROUTED = ['fast', 'standard', 'careful']; // paths the router can end on; the fixed baseline reports "baseline"
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export function groupStats(rs) {
  const n = rs.length;
  const passes = rs.filter((r) => r.pass).length;
  const cite = rs.filter((r) => r.citation?.applicable);
  const citeOk = cite.filter((r) => r.citation.ok).length;
  const routed = rs.filter((r) => ROUTED.includes(r.path));
  return {
    n, passes,
    accuracy: n ? passes / n : null,
    citationN: cite.length,
    citationOk: citeOk,
    citationAccuracy: cite.length ? citeOk / cite.length : null,
    // Averages cover every case in the group. Cases that exit early (refused or abstained before any model) count as 0.
    avgCostUsd: mean(rs.map((r) => r.costUsd ?? 0)),
    avgModelMs: mean(rs.map((r) => r.llmLatencyMs ?? 0)),
    routedN: routed.length,
    cheapPathPct: routed.length ? routed.filter((r) => r.path === 'fast').length / routed.length : null,
    escalatedPct: routed.length ? routed.filter((r) => r.escalations > 0).length / routed.length : null,
  };
}

export function summarize(results) {
  const byCategory = {};
  for (const c of CATEGORY_ORDER) {
    const rs = results.filter((r) => r.category === c);
    if (rs.length) byCategory[c] = groupStats(rs);
  }
  const countBy = (key) => results.reduce((acc, r) => ({ ...acc, [r[key]]: (acc[r[key]] ?? 0) + 1 }), {});
  const judged = results.filter((r) => r.facts && r.judge?.verdict);
  return {
    overall: groupStats(results),
    byCategory,
    diagnostics: {
      status: countBy('status'),
      path: countBy('path'),
      casesWithFallback: results.filter((r) => r.fallbackStages > 0).length,
      casesWithTruncation: results.filter((r) => r.truncatedStages > 0).length,
      estimatorFallbacks: results.filter((r) => r.estimatorFallback).length,
      judgeErrors: results.filter((r) => r.judge?.error).length,
      infraErrors: results.filter((r) => r.infraError).length,
      // Where the two graders disagree. These are the cases to read by hand.
      factsPassJudgeFail: judged.filter((r) => r.facts.found === r.facts.total && r.judge.verdict !== 'correct').map((r) => r.caseId),
      factsFailJudgeCorrect: judged.filter((r) => r.facts.found < r.facts.total && r.judge.verdict === 'correct').map((r) => r.caseId),
    },
  };
}

// Compares two runs on the cases they share. The gate will build its verdict on this.
export function diffRuns(base, cand) {
  const baseById = new Map(base.map((r) => [r.caseId, r]));
  const out = { fixed: [], regressed: [], unchangedPass: [], unchangedFail: [], onlyInBase: [], onlyInCandidate: [] };
  const matched = new Set();
  for (const c of cand) {
    const b = baseById.get(c.caseId);
    if (!b) {
      out.onlyInCandidate.push(c.caseId);
      continue;
    }
    matched.add(c.caseId);
    const entry = { caseId: c.caseId, category: c.category, beforeReason: b.reason, afterReason: c.reason };
    if (!b.pass && c.pass) out.fixed.push(entry);
    else if (b.pass && !c.pass) out.regressed.push(entry);
    else if (c.pass) out.unchangedPass.push(entry);
    else out.unchangedFail.push(entry);
  }
  out.onlyInBase = base.filter((b) => !matched.has(b.caseId)).map((b) => b.caseId);
  const shared = matched.size;
  out.sharedCount = shared;
  out.baseAccuracy = shared ? (out.regressed.length + out.unchangedPass.length) / shared : null;
  out.candidateAccuracy = shared ? (out.fixed.length + out.unchangedPass.length) / shared : null;
  out.deltaPoints = shared ? (out.candidateAccuracy - out.baseAccuracy) * 100 : null;
  out.highRiskRegressions = out.regressed.filter((e) => e.category === 'high-risk');
  return out;
}
