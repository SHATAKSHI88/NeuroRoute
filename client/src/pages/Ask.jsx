import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import AnswerCard from '../components/AnswerCard.jsx';
import TracePanel from '../components/TracePanel.jsx';
import CitationPanel from '../components/CitationPanel.jsx';
import History from '../components/History.jsx';
import Documents from '../components/Documents.jsx';
import SaveCase from '../components/SaveCase.jsx';

const MAX_LEN = 500; // must match the server's guardrail
const EXAMPLES = [
  'How many sick days do I get a year?',
  'My work laptop was stolen. Who do I tell and how quickly?',
  'What is the refund window for annual plans?',
  'Is Quillmark SOC 2 certified?',
];

export default function Ask() {
  const { logout } = useAuth();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { id, trace }
  const [selected, setSelected] = useState(null); // the source shown in the side panel
  const [history, setHistory] = useState([]);

  const loadHistory = useCallback(async () => {
    try {
      setHistory((await api('/api/traces')).traces);
    } catch {
      // History is a convenience. Failing to load it must not stop people asking questions.
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  function fail(err) {
    if (err.status === 401) return logout(); // token expired
    setError(err.status ? err.message : 'Cannot reach the server. It may be waking up, try again in a minute.');
  }

  async function ask(e) {
    e?.preventDefault();
    const q = question.trim();
    if (!q || loading) return;
    setLoading(true);
    setError('');
    setSelected(null);
    try {
      setResult(await api('/api/ask', { method: 'POST', body: { question: q } }));
      loadHistory();
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  }

  async function openTrace(id) {
    setError('');
    setSelected(null);
    try {
      const data = await api(`/api/traces/${id}`);
      setResult(data);
      setQuestion(data.trace.question);
    } catch (err) {
      fail(err);
    }
  }

  return (
    <div className="ask">
      <section>
        {!result && !loading && (
          <header className="a-hero">
            <h2>What do you need to know?</h2>
            <p>Answers come from your documents, with the sources cited.</p>
          </header>
        )}

        <form className="a-box a-composer" onSubmit={ask}>
          <textarea
            rows={3}
            maxLength={MAX_LEN}
            value={question}
            aria-label="Your question"
            placeholder="Ask a question about the documents"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ask()}
          />
          <div className="a-row">
            <span className="a-muted">{question.length}/{MAX_LEN} · Ctrl/⌘ + Enter to send</span>
            <button className="a-send" disabled={loading || !question.trim()}>
              {loading ? 'Thinking…' : 'Ask'}
            </button>
          </div>
        </form>

        {!result && !loading && (
          <div className="a-examples">
            {EXAMPLES.map((ex) => (
              <button type="button" key={ex} onClick={() => setQuestion(ex)}>{ex}</button>
            ))}
          </div>
        )}

        {error && <p className="a-box a-error" role="alert">{error}</p>}

        {loading && (
          <div className="a-box" role="status">
            <p className="a-muted">Working on it. The first question after a quiet period can take up to a minute.</p>
            <div className="a-skeleton" /><div className="a-skeleton" /><div className="a-skeleton" />
          </div>
        )}

        {result && (
          <div className={loading ? 'a-dim' : ''}>
            <AnswerCard trace={result.trace} selected={selected} onSelect={setSelected} />
            <TracePanel key={result.id} trace={result.trace} selected={selected} onSelect={setSelected} />
          </div>
        )}
      </section>

      <aside>
        {selected && <CitationPanel chunk={selected} onClose={() => setSelected(null)} />}
        <Documents />
        <History items={history} activeId={result?.id} onOpen={openTrace} />
      </aside>
    </div>
  );
}