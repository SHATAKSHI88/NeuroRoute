import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { when } from '../format.js';
import PairTable from '../components/PairTable.jsx';

const BANNER = { approved: 'ok', blocked: 'bad', invalid: 'warn' };

function CaseList({ title, items, showWhy, open }) {
  return (
    <details className="panel" open={open}>
      <summary><b>{title}</b> ({items.length})</summary>
      {items.length === 0 ? (
        <p className="muted">None.</p>
      ) : (
        <ul className="list">
          {items.map((e) => (
            <li key={e.caseId} className="case">
              <b>{e.caseId}</b> <span className="muted">[{e.category}]</span> {e.question}
              {showWhy && <div className="muted">before: {e.beforeReason} · after: {e.afterReason}</div>}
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

  if (error) return <p className="error">{error}</p>;
  if (!runs || !gate) return <p className="muted">Loading…</p>;
  if (!gate.state) return <p className="muted">The gate has not been initialised yet.</p>;

  const candidates = runs.filter((r) => r.mode === 'router' && !r.subset && r.name !== gate.state.baselineRun);
  const d = result?.decision;
  return (
    <>
      <h2>Compare: approved baseline vs candidate</h2>
      <p className="muted">
        Baseline: {gate.state.baselineRun}. Fixed reference: {gate.state.fixedRun}. This is a read-only preview. Only the command-line gate can change the baseline.
      </p>
      <label>
        Candidate run:{' '}
        <select value={candidate} onChange={(e) => setCandidate(e.target.value)}>
          {candidates.length === 0 && <option value="">(no candidate runs yet)</option>}
          {candidates.map((r) => <option key={r.name} value={r.name}>{r.name} (settings {r.settingsVersion}, {r.status})</option>)}
        </select>
      </label>

      {d && (
        <>
          <div className={`verdict ${BANNER[d.verdict]}`}>{d.verdict.toUpperCase()}</div>
          {d.problems && <ul>{d.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          {d.rules && (
            <ul className="rules">
              {d.rules.map((r) => (
                <li key={r.id}>
                  <span className={r.passed ? 'pass' : 'fail'}>{r.passed ? 'PASS' : 'FAIL'}</span> {r.title}
                  <div className="muted">{r.detail}</div>
                </li>
              ))}
            </ul>
          )}
          {d.summaries && (
            <section className="panel">
              <PairTable a={d.summaries.baseline} b={d.summaries.candidate} labelA="baseline" labelB="candidate" />
            </section>
          )}
          {d.diff && (
            <>
              <CaseList title="Fixed (baseline failed, candidate passes)" items={d.diff.fixed} showWhy open />
              <CaseList title="Regressed (baseline passed, candidate fails)" items={d.diff.regressed} showWhy open />
              <CaseList title="Unchanged, passing" items={d.diff.unchangedPass} />
              <CaseList title="Unchanged, failing" items={d.diff.unchangedFail} />
            </>
          )}
        </>
      )}

      <section className="panel">
        <h3>Recorded decisions</h3>
        {gate.decisions.length === 0 ? (
          <p className="muted">None yet.</p>
        ) : (
          <table>
            <thead><tr><th>When</th><th>Candidate</th><th>Settings</th><th>Verdict</th></tr></thead>
            <tbody>
              {gate.decisions.map((x) => (
                <tr key={x._id}>
                  <td>{when(x.createdAt)}</td><td>{x.candidateRun}</td><td>{x.candidateVersion}</td>
                  <td className={x.verdict === 'approved' ? 'pass' : 'fail'}>{x.verdict}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}