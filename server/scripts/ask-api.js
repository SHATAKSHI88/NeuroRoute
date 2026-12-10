const API = process.env.API_URL || 'http://localhost:4000';
const question = process.argv.slice(2).join(' ');

const post = async (path, body, token) => {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const { body: auth } = await post('/api/auth/signup', { email: `ask-${Date.now()}@test.local`, password: 'password123' });
const r = await post('/api/ask', { question }, auth.token);
console.log(r.status, r.body.error ?? '');
const t = r.body.trace;
if (t) {
  console.log({
    status: t.status, path: t.path, confidence: t.confidence, answer: t.answer,
    citations: t.citations.map((c) => `${c.docSlug} > ${c.heading}`), costUsd: t.totals.costUsd,
  });
}