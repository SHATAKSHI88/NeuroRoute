import { useEffect, useState } from 'react';
import { api } from '../api.js';

const CATEGORIES = ['easy', 'moderate', 'high-risk', 'adversarial'];

export default function SaveCase({ traceId, trace }) {
  const [open, setOpen] = useState(false);
  const [handbook, setHandbook] = useState([]);
  const [behavior, setBehavior] = useState('answer');
  const [category, setCategory] = useState('moderate');
  const [expected, setExpected] = useState('');
  const [facts, setFacts] = useState('');
  // Start with the documents the answer cited. The user corrects them: a wrong answer may have cited the wrong place.
  const [docs, setDocs] = useState(() => [...new Set(trace.citations.filter((c) => c.source === 'corpus').map((c) => c.docSlug))]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedId, setSavedId] = useState('');

  useEffect(() => {
    if (!open) return;
    api('/api/cases/documents').then((d) => setHandbook(d.documents)).catch(() => setError('Could not load the document list.'));
  }, [open]);

  const toggle = (slug) => setDocs((d) => (d.includes(slug) ? d.filter((x) => x !== slug) : [...d, slug]));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/cases', {
        method: 'POST',
        body: { traceId, behavior, category, expected_answer: expected, facts, gold_docs: docs },
      });
      setSavedId(data.case.caseId);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (savedId) {
    return <p className="a-box a-muted">Saved as <b>{savedId}</b>. It is stored separately, so the benchmark file and past runs are unchanged.</p>;
  }
  if (!open) {
    return (
      <div className="a-row a-start" style={{ marginBottom: 16 }}>
        <button type="button" className="a-link" onClick={() => setOpen(true)}>Wrong answer? Save it as a test case</button>
      </div>
    );
  }
  return (
    <form className="a-box" onSubmit={submit}>
      <strong>Save as a test case</strong>
      <p className="a-muted">Question: {trace.question}</p>

      <label className="a-field" htmlFor="sc-behavior">What should the system have done?</label>
      <select id="sc-behavior" value={behavior} onChange={(e) => setBehavior(e.target.value)}>
        <option value="answer">Answered correctly (I will give the right answer)</option>
        <option value="abstain">Said it couldn't find this</option>
      </select>

      <label className="a-field" htmlFor="sc-expected">{behavior === 'answer' ? 'The correct answer' : "Why the documents don't cover this"}</label>
      <textarea id="sc-expected" rows={3} maxLength={1000} value={expected} onChange={(e) => setExpected(e.target.value)} required />

      {behavior === 'answer' && (
        <>
          <label className="a-field" htmlFor="sc-category">Category</label>
          <select id="sc-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <label className="a-field" htmlFor="sc-facts">Required facts</label>
          <textarea id="sc-facts" rows={3} value={facts} onChange={(e) => setFacts(e.target.value)} placeholder={'2 hours | two hours\nSeverity 2'} />
          <p className="a-muted">One fact per line. Use | between acceptable wordings.</p>

          <span className="a-field">Documents that contain the answer</span>
          <div className="a-grid">
            {handbook.map((d) => (
              <label key={d.slug} className="a-check">
                <input type="checkbox" checked={docs.includes(d.slug)} onChange={() => toggle(d.slug)} />
                {d.title}
              </label>
            ))}
          </div>
        </>
      )}

      {error && <p className="a-error" role="alert">{error}</p>}
      <div className="a-row a-start">
        <button type="submit" className="a-send" disabled={busy}>{busy ? 'Saving…' : 'Save case'}</button>
        <button type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}