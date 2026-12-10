import { pct, usd, ms } from '../format.js';

const ORDER = ['easy', 'moderate', 'high-risk', 'unanswerable', 'adversarial'];
const arrow = (a, b, fmt) => `${a == null ? '–' : fmt(a)} → ${b == null ? '–' : fmt(b)}`;

// a and b are run summaries ({ overall, byCategory }). Cells read "a → b".
export default function PairTable({ a, b, labelA, labelB }) {
  const rows = [...ORDER.filter((c) => a.byCategory[c] || b.byCategory[c]), 'ALL'];
  const get = (s, k) => (k === 'ALL' ? s.overall : s.byCategory[k]);
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr><th>Category</th><th>Accuracy</th><th>Citation accuracy</th><th>Avg cost</th><th>Avg model time</th><th>{labelB} on fast path</th></tr>
        </thead>
        <tbody>
          {rows.map((k) => {
            const [x, y] = [get(a, k), get(b, k)];
            return (
              <tr key={k} className={k === 'ALL' ? 'total' : ''}>
                <td>{k}</td>
                <td>{arrow(x?.accuracy, y?.accuracy, pct)}</td>
                <td>{arrow(x?.citationAccuracy, y?.citationAccuracy, pct)}</td>
                <td>{arrow(x?.avgCostUsd, y?.avgCostUsd, usd)}</td>
                <td>{arrow(x?.avgModelMs, y?.avgModelMs, ms)}</td>
                <td>{y ? pct(y.cheapPathPct) : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted">Cells read {labelA} → {labelB}.</p>
    </div>
  );
}

// Paired horizontal bars per category: fixed (grey) against NeuroRoute (violet).
export function CategoryBars({ title, a, b, metric, fmt }) {
  const keys = ORDER.filter((k) => a.byCategory[k] || b.byCategory[k]);
  const values = keys.flatMap((k) => [a.byCategory[k]?.[metric] ?? 0, b.byCategory[k]?.[metric] ?? 0]);
  const max = metric === 'accuracy' ? 1 : Math.max(...values) || 1;
  const bar = (value, name, cls) => (
    <div className="b-line" aria-label={`${name}: ${value == null ? 'no data' : fmt(value)}`}>
      <span className="b-track"><span className={`b-fill ${cls}`} style={{ width: `${((value ?? 0) / max) * 100}%` }} /></span>
      <span className="b-value">{value == null ? '–' : fmt(value)}</span>
    </div>
  );
  return (
    <section className="b-box">
      <h3>{title}</h3>
      {keys.map((k) => (
        <div key={k} className="b-group">
          <span>{k}</span>
          {bar(a.byCategory[k]?.[metric], `${k}, fixed`, '')}
          {bar(b.byCategory[k]?.[metric], `${k}, NeuroRoute`, 'new')}
        </div>
      ))}
    </section>
  );
}