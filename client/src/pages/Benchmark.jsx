import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { pct, usd, ms } from '../format.js';
import PairTable, { CategoryBars } from '../components/PairTable.jsx';

const Mark = ({ r }) =>
  r ? <span className={`b-mark ${r.pass ? 'good' : 'poor'}`} title={r.reason}>{r.pass ? '✓ Pass' : '✗ Fail'}</span> : '–';

function Metric({ label, before, after, fmt, lowerIsBetter }) {
  const diff = before == null || after == null ? 0 : after - before;
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  const change = !diff ? 'No change' : lowerIsBetter && before
    ? `${Math.round(Math.abs(diff / before) * 100)}% ${diff < 0 ? 'lower' : 'higher'}`
    : `${Math.round(Math.abs(diff) * 100)} points ${diff > 0 ? 'higher' : 'lower'}`;
  return (
    <div className="b-box">
      <div className="b-muted">{label}</div>
      <div className="b-big">{fmt(after)}</div>
      <div className="b-muted">Fixed: {fmt(before)}</div>
      <span className={`b-mark ${!diff ? '' : good ? 'good' : 'poor'}`}>{change}</span>
    </div>
  );
}

export default function Benchmark() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('all');
  useEffect(() => {
    api('/api/gate').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="bench"><p className="b-box b-error" role="alert">{error}</p></div>;
  if (!data) return <div className="bench" role="status" aria-label="Loading benchmark"><div className="b-box b-skeleton" /><div className="b-box b-skeleton" /></div>;
  if (!data.state) return <div className="bench"><p className="b-box">No baseline yet. Run the benchmark and initialise the gate first.</p></div>;

  const { baseline, fixed, cases } = data;
  const o = baseline.summary.overall;
  const f = fixed.summary.overall;
  const categories = [...new Set(cases.map((c) => c.category))];
  const shown = cases.filter((c) => category === 'all' || c.category === category);
  const bars = { a: fixed.summary, b: baseline.summary };
  return (
    <div className="bench">
      <p className="b-muted">
        Fixed = {fixed.name}, NeuroRoute = {baseline.name} (settings {baseline.settingsVersion}), corpus {baseline.corpusHash}.
        Real runs on {o.n} labelled questions. Model time excludes retrieval and queueing.
      </p>
      <div className="b-grid">
        <Metric label="Accuracy" before={f.accuracy} after={o.accuracy} fmt={pct} />
        <Metric label="Avg cost per question" before={f.avgCostUsd} after={o.avgCostUsd} fmt={usd} lowerIsBetter />
        <Metric label="Avg model time" before={f.avgModelMs} after={o.avgModelMs} fmt={ms} lowerIsBetter />
        <div className="b-box">
          <div className="b-muted">Kept on the fast path</div>
          <div className="b-big">{pct(o.cheapPathPct)}</div>
          <meter min="0" max="1" value={o.cheapPathPct ?? 0} aria-label="Share kept on the fast path" />
        </div>
      </div>

      <p className="b-muted"><i className="b-key" /> Fixed <i className="b-key new" /> NeuroRoute</p>
      <div className="b-grid wide">
        <CategoryBars title="Accuracy" metric="accuracy" fmt={pct} {...bars} />
        <CategoryBars title="Average cost" metric="avgCostUsd" fmt={usd} {...bars} />
        <CategoryBars title="Average model time" metric="avgModelMs" fmt={ms} {...bars} />
      </div>

      <section className="b-box">
        <h3>By category</h3>
        <PairTable a={fixed.summary} b={baseline.summary} labelA="fixed" labelB="NeuroRoute" />
      </section>

      <section className="b-box">
        <div className="b-head">
          <h3>Every question ({shown.length})</h3>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th>ID</th><th>Category</th><th>Question</th><th>Fixed</th><th>NeuroRoute</th><th>Path</th><th>Cost</th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.caseId}>
                  <td>{c.caseId}</td>
                  <td>{c.category}</td>
                  <td className="wrap">{c.question}</td>
                  <td><Mark r={c.fixed} /></td>
                  <td><Mark r={c.router} /></td>
                  <td>{c.router?.path && <span className="b-mark">{c.router.path}</span>}</td>
                  <td>{usd(c.router?.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}