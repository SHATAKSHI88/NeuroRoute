import { usd, ms, pct } from '../format.js';

function Row({ label, children }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function Section({ title, open, children }) {
  return (
    <details className="a-section" open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}

export default function TracePanel({ trace, onSelect, selected }) {
  const t = trace.totals;
  const cited = new Set(trace.citations.map((c) => c.n));
  const last = trace.attempts[trace.attempts.length - 1];
  const parts = trace.confidenceParts;

  return (
    <div className="a-box a-trace">
      <strong>How this was answered</strong>

      <Section title="Summary" open>
      <dl className="a-kv">
        <Row label="Status">{trace.status}{trace.exitReason ? ` (${trace.exitReason})` : ''}</Row>
        <Row label="Mode">{trace.mode}, settings {trace.settingsVersion}</Row>
        <Row label="Final path">{trace.path}</Row>
        <Row label="Model calls">{t.calls}</Row>
        <Row label="Tokens in / out">{t.promptTokens} / {t.completionTokens}</Row>
        <Row label="Cost estimate">{usd(t.costUsd)}</Row>
        <Row label="Model time">{ms(t.llmLatencyMs)}</Row>
        <Row label="Retrieval time">{ms(trace.retrievalMs)}</Row>
        <Row label="Total time">{ms(trace.wallMs)}</Row>
      </dl>
      </Section>

      {trace.estimate && (
        <Section title="Routing">
          <p>
            Estimator: difficulty <b>{trace.estimate.difficulty}</b>, risk <b>{trace.estimate.risk}</b>
            {trace.estimatorFallback && <span className="a-muted"> (estimator failed, defaults used)</span>}
            <br />
            Started on <b>{trace.plannedPath}</b>: {trace.plannerReason}.
          </p>
        </Section>
      )}

      {trace.mode === 'router' && trace.path !== 'none' && (
        <Section title="Escalation">
          {trace.escalations.length === 0 ? (
            <p className="a-muted">None.</p>
          ) : (
            <ul>
              {trace.escalations.map((e, i) => (
                <li key={i}>{e.from} → {e.to ?? 'stopped'}: {e.reason}</li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {parts && (
        <Section title={`Confidence ${pct(trace.confidence)}`}>
          <dl className="a-kv">
            <Row label="Model self-rating">{pct(parts.self)}</Row>
            <Row label="Grounding in sources">{pct(parts.grounding)}</Row>
            <Row label="Verifier">
              {parts.verifier == null ? 'not run' : `${pct(parts.verifier)} (${last?.verifier?.verdict ?? '?'})`}
            </Row>
          </dl>
          {last?.verifier?.issue && <p className="a-muted">Verifier note: {last.verifier.issue}</p>}
        </Section>
      )}

      {trace.stages.length > 0 && (
        <Section title="Model calls">
          <div className="a-scroll">
            <table>
              <thead>
                <tr><th>Stage</th><th>Model</th><th>Tokens in/out</th><th>Cost</th><th>Time</th></tr>
              </thead>
              <tbody>
                {trace.stages.map((s, i) => (
                  <tr key={i}>
                    <td>{s.name}</td>
                    <td>
                      {s.model}
                      {s.fallbackUsed && <span className="a-tag warn" title={`Asked for ${s.requestedModel}`}>fallback</span>}
                      {s.cached && <span className="a-tag" title="Replayed from cache. Time is the original measurement.">cached</span>}
                      {s.truncated && <span className="a-tag bad">truncated</span>}
                    </td>
                    <td>{s.promptTokens} / {s.completionTokens}</td>
                    <td>{usd(s.costUsd)}</td>
                    <td>{ms(s.latencyMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section title={`Retrieved sources (${trace.retrieved.length})`}>
      {trace.retrieved.length === 0 ? (
        <p className="a-muted">None.</p>
      ) : (
        <ul className="a-list">
          {trace.retrieved.map((c) => (
            <li key={c.n}>
              <button className={`a-item ${selected?.n === c.n ? 'active' : ''} ${cited.has(c.n) ? 'cited' : ''}`} onClick={() => onSelect(c)}>
                <span><b>[{c.n}]</b> {c.docTitle}{c.heading ? ` › ${c.heading}` : ''}</span>
                <span className="a-muted">
                  {c.score.toFixed(3)} · {c.source === 'corpus' ? 'sample handbook' : 'your upload'}
                  {cited.has(c.n) ? ' · cited' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      </Section>
      {trace.exitReason === 'low-retrieval-score' && (
        <p className="a-muted">The best match scored {trace.retrieved[0]?.score.toFixed(3)}, below the abstain threshold, so no model was called.</p>
      )}
    </div>
  );
}