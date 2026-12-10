import { when } from '../format.js';

export default function History({ items, activeId, onOpen }) {
  return (
    <section className="panel">
      <strong>Your recent questions</strong>
      {items.length === 0 && <p className="muted">Nothing yet.</p>}
      <ul className="list">
        {items.map((h) => (
          <li key={h._id}>
            <button className={`link-row ${h._id === activeId ? 'active' : ''}`} onClick={() => onOpen(h._id)}>
              <span className="q">{h.question}</span>
              <span className="muted">{h.status} · {h.path} · {when(h.createdAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}