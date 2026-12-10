import { summarize, diffRuns } from './metrics.js';

const pct = (x) => (x == null ? '-' : `${(x * 100).toFixed(1)}%`);
const usd = (x) => (x == null ? '-' : `$${x.toFixed(5)}`);
const secs = (x) => (x == null ? '-' : `${(x / 1000).toFixed(2)}s`);
const snippet = (s, n = 180) => String(s ?? '').replace(/\s+/g, ' ').slice(0, n);
const byId = (a, b) => a.caseId.localeCompare(b.caseId);

function table(headers, rows) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join('  ');
  return [line(headers), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n');
}

const entriesOf = (s) => [...Object.entries(s.byCategory), ['ALL', s.overall]];
const citation = (g) => (g.citationN ? `${g.citationOk}/${g.citationN} (${pct(g.citationAccuracy)})` : '-');

function header(run, results) {
  return [
    `Run ${run.name}  mode=${run.mode}  settings=${run.settingsVersion}  status=${run.status}${run.devMode ? '  DEV_MODE' : ''}`,
    `corpus ${run.corpusHash}  questions ${run.questionsHash}  cases ${results.length}/${run.caseCount}`,
  ];
}

export function formatRunReport(run, results) {
  const s = summarize(results);
  const d = s.diagnostics;
  const lines = [...header(run, results), ''];
  lines.push(table(
    ['category', 'pass', 'accuracy', 'citation acc', 'avg cost', 'avg model time', 'on fast path'],
    entriesOf(s).map(([name, g]) => [name, `${g.passes}/${g.n}`, pct(g.accuracy), citation(g), usd(g.avgCostUsd), secs(g.avgModelMs), pct(g.cheapPathPct)])
  ));
  lines.push('', 'Diagnostics');
  lines.push(`  status counts:     ${JSON.stringify(d.status)}`);
  lines.push(`  final paths:       ${JSON.stringify(d.path)}`);
  lines.push(`  escalated:         ${pct(s.overall.escalatedPct)} of routed cases`);
  lines.push(`  Gemini fallback in ${d.casesWithFallback} cases, truncated in ${d.casesWithTruncation}, estimator fallback in ${d.estimatorFallbacks}`);
  lines.push(`  judge errors: ${d.judgeErrors}   infrastructure errors: ${d.infraErrors}`);
  lines.push(`  facts all present but judge not "correct": ${d.factsPassJudgeFail.join(', ') || 'none'}`);
  lines.push(`  facts missing but judge says "correct":    ${d.factsFailJudgeCorrect.join(', ') || 'none'}`);
  const failed = results.filter((r) => !r.pass).sort(byId);
  lines.push('', `Failed cases (${failed.length})`);
  for (const r of failed) {
    lines.push(`  ${r.caseId} [${r.category}] path=${r.path}: ${r.reason}`);
    if (r.status === 'answered') lines.push(`      answer: ${snippet(r.trace?.answer)}`);
  }
  return lines.join('\n');
}

// Reads left to right as "A -> B", e.g. fixed baseline -> router.
export function formatComparison(runA, resultsA, runB, resultsB) {
  const sa = summarize(resultsA);
  const sb = summarize(resultsB);
  const d = diffRuns(resultsA, resultsB);
  const names = [...Object.keys(sa.byCategory), 'ALL'];
  const get = (s, name) => (name === 'ALL' ? s.overall : s.byCategory[name]);
  const both = (name, fn) => {
    const [a, b] = [get(sa, name), get(sb, name)];
    return `${a ? fn(a) : '-'} -> ${b ? fn(b) : '-'}`;
  };

  const lines = [`A = ${runA.name} (${runA.mode}, ${runA.settingsVersion}, ${runA.status})`, `B = ${runB.name} (${runB.mode}, ${runB.settingsVersion}, ${runB.status})`];
  if (runA.corpusHash !== runB.corpusHash || runA.questionsHash !== runB.questionsHash) {
    lines.push('WARNING: these runs used different corpus or question sets, so the comparison is not valid.');
  }
  lines.push('', table(
    ['category', 'accuracy', 'citation acc', 'avg cost', 'avg model time', 'B on fast'],
    names.map((n) => [
      n,
      both(n, (g) => pct(g.accuracy)),
      both(n, (g) => (g.citationN ? pct(g.citationAccuracy) : '-')),
      both(n, (g) => usd(g.avgCostUsd)),
      both(n, (g) => secs(g.avgModelMs)),
      get(sb, n) ? pct(get(sb, n).cheapPathPct) : '-',
    ])
  ));
  lines.push('', `On ${d.sharedCount} shared cases: accuracy ${pct(d.baseAccuracy)} -> ${pct(d.candidateAccuracy)} (${d.deltaPoints >= 0 ? '+' : ''}${d.deltaPoints?.toFixed(1)} points)`);
  lines.push(`Fixed (A failed, B passes): ${d.fixed.map((e) => e.caseId).join(', ') || 'none'}`);
  lines.push(`Regressed (A passed, B fails): ${d.regressed.length ? '' : 'none'}`);
  for (const e of d.regressed) lines.push(`  ${e.caseId} [${e.category}]: ${e.afterReason}`);
  lines.push(`High-risk regressions: ${d.highRiskRegressions.length}`);
  lines.push(`Unchanged: ${d.unchangedPass.length} pass, ${d.unchangedFail.length} fail`);
  if (d.onlyInBase.length || d.onlyInCandidate.length) lines.push(`Not in both runs (ignored): ${[...d.onlyInBase, ...d.onlyInCandidate].join(', ')}`);
  return lines.join('\n');
}

// A spread-out sample of judged answers for hand-checking whether you agree with the judge.
export function formatJudgeSample(results, n, casesById) {
  const judged = results.filter((r) => r.judge?.verdict).sort(byId);
  if (!judged.length) return 'No judged answers in this run.';
  const step = Math.max(1, Math.floor(judged.length / n));
  const picks = judged.filter((_, i) => i % step === 0).slice(0, n);
  const lines = ['Judge hand-check sample: for each, decide AGREE or DISAGREE with the judge', ''];
  for (const r of picks) {
    const tc = casesById.get(r.caseId);
    lines.push(`${r.caseId} [${r.category}]  judge: ${r.judge.verdict} - ${r.judge.reason}  (facts ${r.facts?.found}/${r.facts?.total})`);
    lines.push(`  Q: ${tc?.question}`);
    lines.push(`  Expected: ${tc?.expected_answer}`);
    lines.push(`  Answer:   ${snippet(r.trace?.answer, 400)}`, '');
  }
  return lines.join('\n');
}
