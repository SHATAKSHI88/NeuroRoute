import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { when } from '../format.js';
import PairTable from '../components/PairTable.jsx';

const TONE = { approved: 'good', blocked: 'poor', invalid: 'caution' };

function CaseList({ title, items, showWhy, open, tone = '' }) {
  return (
    <details className={`c-box c-cases ${tone}`} open={open}>
      <summary><span className="c-count">{items.length}</span>{title}</summary>
      {items.length === 0 ? (
        <p className="c-muted">None.</p>
      ) : (
        <ul className="c-list">
          {items.map((e) => (
            <li key={e.caseId}>
              <b>{e.caseId}</b> <span className="c-pill">{e.category}</span> {e.question}
              {showWhy && <div className="c-muted">before: {e.beforeReason} · after: {e.afterReason}</div>}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export default function Compare() {
  const [runs, setRuns] = useState(null);
  const [gate, setGate] = useState(null);
  const [candidate, setCandidate] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/api/eval/runs'), api('/api/gate')])
      .then(([r, g]) => {
        setRuns(r.runs);
        setGate(g);
        const pick = r.runs.find((x) => x.mode === 'router' && !x.subset && x.name !== g.state?.baselineRun);
        if (pick) setCandidate(pick.name);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!candidate) return;
    setResult(null);
    api(`/api/compare?candidate=${encodeURIComponent(candidate)}`).then(setResult).catch((e) => setError(e.message));
  }, [candidate]);

  if (error) return <div className="compare"><p className="c-box poor" role="alert">{error}</p></div>;
  if (!runs || !gate) return <div className="compare"><p className="c-box" role="status">Loading comparison data…</p></div>;
  if (!gate.state) return <div className="compare"><p className="c-box">The gate has not been initialised yet.</p></div>;

  const candidates = runs.filter((r) => r.mode === 'router' && !r.subset && r.name !== gate.state.baselineRun);
  const d = result?.decision;
  return (
    <div className="compare">
      <p className="c-muted">
        Baseline: {gate.state.baselineRun}. Fixed reference: {gate.state.fixedRun}. This is a read-only preview. Only the command-line gate can change the baseline.
      </p>
      <label className="c-box c-picker">
        Candidate run
        <select value={candidate} onChange={(e) => setCandidate(e.target.value)}>
          {candidates.length === 0 && <option value="">(no candidate runs yet)</option>}
          {candidates.map((r) => <option key={r.name} value={r.name}>{r.name} (settings {r.settingsVersion}, {r.status})</option>)}
        </select>
      </label>

      {candidate && !result && <p className="c-box" role="status">Comparing runs…</p>}

      {d && (
        <>
          <div className={`c-box c-verdict ${TONE[d.verdict]}`}>
            <h2>{d.verdict.toUpperCase()}</h2>
            {d.rules && <span>{d.rules.filter((r) => r.passed).length} of {d.rules.length} rules passed</span>}
            {d.problems && <ul>{d.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          </div>
          {d.rules && (
            <ul className="c-box c-list">
              {d.rules.map((r) => (
                <li key={r.id} className="c-rule">
                  <span className={`c-pill ${r.passed ? 'good' : 'poor'}`}>{r.passed ? '✓ PASS' : '✗ FAIL'}</span>
                  <div>
                    {r.title}
                    <div className="c-muted">{r.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {d.summaries && (
            <section className="c-box">
              <PairTable a={d.summaries.baseline} b={d.summaries.candidate} labelA="baseline" labelB="candidate" />
            </section>
          )}
          {d.diff && (
            <>
              <CaseList tone="good" title="Fixed (baseline failed, candidate passes)" items={d.diff.fixed} showWhy open />
              <CaseList tone="poor" title="Regressed (baseline passed, candidate fails)" items={d.diff.regressed} showWhy open />
              <CaseList title="Unchanged, passing" items={d.diff.unchangedPass} />
              <CaseList title="Unchanged, failing" items={d.diff.unchangedFail} />
            </>
          )}
        </>
      )}

      <section className="c-box">
        <h3>Recorded decisions</h3>
        {gate.decisions.length === 0 ? (
          <p className="c-muted">None yet.</p>
        ) : (
          <div className="scroll">
          <table>
            <thead><tr><th>When</th><th>Candidate</th><th>Settings</th><th>Verdict</th></tr></thead>
            <tbody>
              {gate.decisions.map((x) => (
                <tr key={x._id}>
                  <td>{when(x.createdAt)}</td><td>{x.candidateRun}</td><td>{x.candidateVersion}</td>
                  <td><span className={`c-pill ${TONE[x.verdict]}`}>{x.verdict}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </section>
    </div>
  );
}