export default function CitationPanel({ chunk, onClose }) {
  return (
    <section className="panel">
      <div className="row">
        <strong>Source [{chunk.n}]</strong>
        <span className="spacer" />
        <button className="link" onClick={onClose}>Close</button>
      </div>
      <p className="muted">{chunk.docTitle}{chunk.heading ? ` › ${chunk.heading}` : ''}</p>
      <p className="muted">
        {chunk.source === 'corpus' ? 'Sample handbook' : 'Your upload'} · similarity {chunk.score.toFixed(3)}
      </p>
      <blockquote>{chunk.text}</blockquote>
    </section>
  );
}