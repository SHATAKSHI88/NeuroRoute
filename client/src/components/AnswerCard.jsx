import { pct } from '../format.js';

const STATUS = {
  answered: { label: 'Answered', cls: 'ok' },
  abstained: { label: 'Not found in the documents', cls: 'warn' },
  refused: { label: 'Request refused', cls: 'bad' },
  error: { label: 'Error', cls: 'bad' },
};

export default function AnswerCard({ trace, onSelect, selected }) {
  const status = STATUS[trace.status] ?? STATUS.error;
  return (
    <article className="panel">
      <div className="row">
        <span className={`badge ${status.cls}`}>{status.label}</span>
        {trace.path !== 'none' && <span className="badge">{trace.path} path</span>}
        {trace.confidence != null && <span className="muted">confidence {pct(trace.confidence)}</span>}
      </div>
      {/* Model output is untrusted: React escapes it as text. Never use dangerouslySetInnerHTML here. */}
      <p className="answer">{trace.answer}</p>
      {trace.citations.length > 0 && (
        <div className="row">
          <span className="muted">Sources:</span>
          {trace.citations.map((c) => (
            <button key={c.n} className={`chip ${selected?.n === c.n ? 'active' : ''}`} onClick={() => onSelect(c)}>
              [{c.n}] {c.docTitle}{c.heading ? ` › ${c.heading}` : ''}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}