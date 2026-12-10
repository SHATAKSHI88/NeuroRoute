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