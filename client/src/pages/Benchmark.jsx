import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { pct, usd, ms } from '../format.js';
import PairTable from '../components/PairTable.jsx';

const Mark = ({ r }) => (r ? <span className={r.pass ? 'pass' : 'fail'} title={r.reason}>{r.pass ? '✓' : '✗'}</span> : '–');

export default function Benchmark() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/gate').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.state) return <p className="muted">No baseline yet. Run the benchmark and initialise the gate first.</p>;

  const { baseline, fixed, cases } = data;
  const o = baseline.summary.overall;
  const f = fixed.summary.overall;
  return (
    <>
      <h2>Benchmark: fixed pipeline vs NeuroRoute</h2>
      <p className="muted">
        Fixed = {fixed.name}, NeuroRoute = {baseline.name} (settings {baseline.settingsVersion}), corpus {baseline.corpusHash}.
        Real runs on {o.n} labelled questions. Model time excludes retrieval and queueing.
      </p>
      <div className="stats">
        <div className="panel"><div className="muted">Accuracy</div><b>{pct(f.accuracy)} → {pct(o.accuracy)}</b></div>
        <div className="panel"><div className="muted">Avg cost per question</div><b>{usd(f.avgCostUsd)} → {usd(o.avgCostUsd)}</b></div>
        <div className="panel"><div className="muted">Avg model time</div><b>{ms(f.avgModelMs)} → {ms(o.avgModelMs)}</b></div>
        <div className="panel"><div className="muted">Kept on the fast path</div><b>{pct(o.cheapPathPct)}</b></div>
      </div>
      <section className="panel">
        <h3>By category</h3>
        <PairTable a={fixed.summary} b={baseline.summary} labelA="fixed" labelB="NeuroRoute" />
      </section>
      <section className="panel">
        <h3>Every question</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>ID</th><th>Category</th><th>Question</th><th>Fixed</th><th>NeuroRoute</th><th>Path</th><th>Cost</th></tr></thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.caseId}>
                  <td>{c.caseId}</td>
                  <td>{c.category}</td>
                  <td className="wrap">{c.question}</td>
                  <td><Mark r={c.fixed} /></td>
                  <td><Mark r={c.router} /></td>
                  <td>{c.router?.path}</td>
                  <td>{usd(c.router?.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}