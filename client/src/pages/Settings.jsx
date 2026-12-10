import { useEffect, useState } from 'react';
import { api } from '../api.js';

const show = (v) => (typeof v === 'object' ? JSON.stringify(v) : String(v));

export default function Settings() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/gate').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  const { answerPrompt, riskKeywords, ...rest } = data.baseline?.settings ?? {};
  return (
    <>
      <h2>Settings</h2>
      <p className="muted">
        Read-only. The live app uses the settings of the approved baseline ({data.baseline?.name ?? 'built-in defaults'}).
        To change them: write a candidate settings file, run the benchmark on it, then run the gate. Only an approved candidate becomes the baseline.
      </p>
      <section className="panel">
        <h3>Approved settings{rest.version ? `, version ${rest.version}` : ''}</h3>
        <dl className="kv">
          {Object.entries(rest).map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{show(v)}</dd></div>
          ))}
        </dl>
        <details><summary>Risk keywords ({riskKeywords?.length ?? 0})</summary><p>{riskKeywords?.join(', ')}</p></details>
        <details><summary>Answer prompt</summary><pre className="prompt">{answerPrompt}</pre></details>
      </section>
      <section className="panel">
        <h3>Model slots</h3>
        <table>
          <thead><tr><th>Slot</th><th>Model</th><th>Reasoning effort</th><th>Fallback</th></tr></thead>
          <tbody>
            {Object.entries(data.slots).map(([name, c]) => (
              <tr key={name}><td>{name}</td><td>{c.model}</td><td>{c.effort ?? '–'}</td><td>{c.fallback ?? '–'}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="muted">Slots are set in code and are not versioned by the gate.</p>
      </section>
    </>
  );
}