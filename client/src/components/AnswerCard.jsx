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
    <article className={`a-box a-answer ${status.cls}`}>
      <div className="a-row a-start">
        <span className={`a-pill ${status.cls}`}>{status.label}</span>
        {trace.path !== 'none' && <span className="a-pill">{trace.path} path</span>}
        {trace.confidence != null && <span className="a-muted a-conf">
            Confidence <meter min="0" max="1" value={trace.confidence} /> {pct(trace.confidence)}
          </span>}
      </div>
      {/* Model output is untrusted: React escapes it as text. Never use dangerouslySetInnerHTML here. */}
      <p className="a-text">{trace.answer}</p>
      {trace.citations.length > 0 && (
        <div className="a-row a-start">
          <span className="a-muted">Sources</span>
          {trace.citations.map((c) => (
            <button key={c.n} className={`a-chip ${selected?.n === c.n ? 'active' : ''}`} onClick={() => onSelect(c)}>
              <b>{c.n}</b> {c.docTitle}{c.heading ? ` › ${c.heading}` : ''}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}