export default function CitationPanel({ chunk, onClose }) {
  return (
    <section className="a-box" aria-label={`Source ${chunk.n}`}>
      <div className="a-row">
        <strong>Source [{chunk.n}]</strong>
        <button className="a-link" onClick={onClose}>Close</button>
      </div>
      <p className="a-muted">{chunk.docTitle}{chunk.heading ? ` › ${chunk.heading}` : ''}</p>
      <p className="a-muted">
        {chunk.source === 'corpus' ? 'Sample handbook' : 'Your upload'} · similarity {chunk.score.toFixed(3)}
      </p>
      <blockquote>{chunk.text}</blockquote>
    </section>
  );
}