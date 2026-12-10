import { when } from '../format.js';

export default function History({ items, activeId, onOpen }) {
  return (
    <section className="a-box">
      <strong>Your recent questions</strong>
      {items.length === 0 && <p className="a-muted">Questions you ask will appear here.</p>}
      <ul className="a-list">
        {items.map((h) => (
          <li key={h._id}>
            <button className={`a-item ${h._id === activeId ? 'active' : ''}`} onClick={() => onOpen(h._id)}>
              <span><i className={`a-dot ${h.status}`} />{h.question}</span>
              <span className="a-muted">{h.status} · {h.path} · {when(h.createdAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}