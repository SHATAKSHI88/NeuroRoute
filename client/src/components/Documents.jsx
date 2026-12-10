import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getToken } from '../api.js';
import { useAuth } from '../auth.jsx';

const BASE = import.meta.env.VITE_API_URL;
const MAX_MB = 5;
const MAX_DOCS = 5; // same limit as the server

export default function Documents() {
  const { logout } = useAuth();
  const [docs, setDocs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);

  const load = useCallback(async () => {
    try {
      setDocs((await api('/api/documents')).documents);
    } catch {
      // The list is a convenience. Failing to load it must not break the page.
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same file be picked again
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That PDF is larger than ${MAX_MB} MB.`);
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${BASE}/api/documents`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` }, // no Content-Type: the browser adds the multipart boundary
        body: form,
      });
      if (res.status === 401) return logout();
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
      await load();
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Cannot reach the server. It may be waking up, try again in a minute.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
    if (!window.confirm('Delete this document and its indexed text?')) return;
    try {
      await api(`/api/documents/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="a-box">
      <div className="a-row">
        <strong>Your documents</strong>
        <button type="button" disabled={busy || docs.length >= MAX_DOCS} onClick={() => input.current?.click()}>
          {busy ? 'Indexing…' : 'Upload PDF'}
        </button>
      </div>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={upload} />
      <p className="a-muted">
        Questions search the sample handbook and your PDFs. Only you can see your uploads. Up to {MAX_DOCS} PDFs of {MAX_MB} MB, text only (no scans).
      </p>
      {error && <p className="a-error" role="alert">{error}</p>}
      <ul className="a-list">
        {docs.map((d) => (
          <li key={d.id} className="a-row">
            <span>{d.title}<br /><span className="a-muted">{d.chunkCount} chunks</span></span>
            <button type="button" className="a-link" onClick={() => remove(d.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  );
}