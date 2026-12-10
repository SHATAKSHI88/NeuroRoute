import { usd, ms, pct } from '../format.js';

function Row({ label, children }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

export default function TracePanel({ trace, onSelect, selected }) {
  const t = trace.totals;
  const cited = new Set(trace.citations.map((c) => c.n));
  const last = trace.attempts[trace.attempts.length - 1];
  const parts = trace.confidenceParts;

  return (
    <details className="panel" open>
      <summary><strong>Trace</strong></summary>

      <h4>Summary</h4>
      <dl className="kv">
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

      {trace.estimate && (
        <>
          <h4>Routing</h4>
          <p>
            Estimator: difficulty <b>{trace.estimate.difficulty}</b>, risk <b>{trace.estimate.risk}</b>
            {trace.estimatorFallback && <span className="muted"> (estimator failed, defaults used)</span>}
            <br />
            Started on <b>{trace.plannedPath}</b>: {trace.plannerReason}.
          </p>
        </>
      )}

      {trace.mode === 'router' && trace.path !== 'none' && (
        <>
          <h4>Escalation</h4>
          {trace.escalations.length === 0 ? (
            <p className="muted">None.</p>
          ) : (
            <ul>
              {trace.escalations.map((e, i) => (
                <li key={i}>{e.from} → {e.to ?? 'stopped'}: {e.reason}</li>
              ))}
            </ul>
          )}
        </>
      )}

      {parts && (
        <>
          <h4>Confidence {pct(trace.confidence)}</h4>
          <dl className="kv">
            <Row label="Model self-rating">{pct(parts.self)}</Row>
            <Row label="Grounding in sources">{pct(parts.grounding)}</Row>
            <Row label="Verifier">
              {parts.verifier == null ? 'not run' : `${pct(parts.verifier)} (${last?.verifier?.verdict ?? '?'})`}
            </Row>
          </dl>
          {last?.verifier?.issue && <p className="muted">Verifier note: {last.verifier.issue}</p>}
        </>
      )}

      {trace.stages.length > 0 && (
        <>
          <h4>Model calls</h4>
          <div className="scroll">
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
                      {s.fallbackUsed && <span className="tag warn" title={`Asked for ${s.requestedModel}`}>fallback</span>}
                      {s.cached && <span className="tag" title="Replayed from cache. Time is the original measurement.">cached</span>}
                      {s.truncated && <span className="tag bad">truncated</span>}
                    </td>
                    <td>{s.promptTokens} / {s.completionTokens}</td>
                    <td>{usd(s.costUsd)}</td>
                    <td>{ms(s.latencyMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h4>Retrieved sources</h4>
      {trace.retrieved.length === 0 ? (
        <p className="muted">None.</p>
      ) : (
        <ul className="list">
          {trace.retrieved.map((c) => (
            <li key={c.n}>
              <button className={`link-row ${selected?.n === c.n ? 'active' : ''}`} onClick={() => onSelect(c)}>
                <span><b>[{c.n}]</b> {c.docTitle}{c.heading ? ` › ${c.heading}` : ''}</span>
                <span className="muted">
                  {c.score.toFixed(3)} · {c.source === 'corpus' ? 'sample handbook' : 'your upload'}
                  {cited.has(c.n) ? ' · cited' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {trace.exitReason === 'low-retrieval-score' && (
        <p className="muted">The best match scored {trace.retrieved[0]?.score.toFixed(3)}, below the abstain threshold, so no model was called.</p>
      )}
    </details>
  );
}