import { useEffect, useState } from 'react';
import { api } from '../api.js';

const show = (v) => (typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v));

export default function Settings() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/gate').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="settings"><p className="s-box s-error" role="alert">{error}</p></div>;
  if (!data) return <div className="settings"><p className="s-box" role="status">Loading settings…</p></div>;
  const { answerPrompt, riskKeywords, ...rest } = data.baseline?.settings ?? {};
  return (
    <div className="settings">
      <p className="s-muted">
        Read-only. The live app uses the settings of the approved baseline ({data.baseline?.name ?? 'built-in defaults'}).
        To change them: write a candidate settings file, run the benchmark on it, then run the gate. Only an approved candidate becomes the baseline.
      </p>

      <section className="s-box">
        <h3>Approved settings{rest.version ? `, version ${rest.version}` : ''}</h3>
        <dl className="s-list">
          {Object.entries(rest).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd><pre>{show(v)}</pre></dd></div>
          ))}
        </dl>
      </section>

      <section className="s-box">
        <h3>Model slots</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>Slot</th><th>Model</th><th>Reasoning effort</th><th>Fallback</th></tr></thead>
            <tbody>
              {Object.entries(data.slots).map(([name, c]) => (
                <tr key={name}><td>{name}</td><td className="s-mono">{c.model}</td><td>{c.effort ?? '–'}</td><td className="s-mono">{c.fallback ?? '–'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="s-muted">Slots are set in code and are not versioned by the gate.</p>
      </section>

      <section className="s-box">
        <h3>Risk keywords ({riskKeywords?.length ?? 0})</h3>
        <ul className="s-chips">
          {riskKeywords?.map((word) => <li key={word}>{word}</li>)}
        </ul>
      </section>

      <details className="s-box">
        <summary>Answer prompt</summary>
        <pre className="s-prompt">{answerPrompt}</pre>
      </details>
    </div>
  );
}