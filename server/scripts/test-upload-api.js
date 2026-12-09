import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const API = process.env.API_URL || 'http://localhost:4000';
const [pdfPath, query = 'summary of this document'] = process.argv.slice(2);
if (!pdfPath) {
  console.error('Usage: node scripts/test-upload-api.js <file.pdf> ["a question about that PDF"]');
  process.exit(1);
}

async function call(path, { method = 'GET', token, json, form } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json && { 'Content-Type': 'application/json' }) },
    body: json ? JSON.stringify(json) : form,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const check = (label, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', label);
  if (!ok) process.exitCode = 1;
};

const stamp = Date.now();
const signup = async (name) =>
  (await call('/api/auth/signup', { method: 'POST', json: { email: `${name}-${stamp}@test.local`, password: 'password123' } })).body.token;
const [alice, bob] = [await signup('alice'), await signup('bob')];

const pdfForm = new FormData();
pdfForm.append('file', new Blob([await readFile(pdfPath)], { type: 'application/pdf' }), basename(pdfPath));
const up = await call('/api/documents', { method: 'POST', token: alice, form: pdfForm });
console.log('upload response:', up.status, up.body);
check('alice can upload a PDF', up.status === 201);
const docId = up.body.document?.id;

const fakeForm = new FormData();
fakeForm.append('file', new Blob(['this is not a pdf'], { type: 'application/pdf' }), 'fake.pdf');
check('a fake .pdf is rejected', (await call('/api/documents', { method: 'POST', token: alice, form: fakeForm })).status === 415);

check('alice lists 1 document', (await call('/api/documents', { token: alice })).body.documents?.length === 1);
check('bob lists 0 documents', (await call('/api/documents', { token: bob })).body.documents?.length === 0);

const asAlice = await call('/api/documents/search', { method: 'POST', token: alice, json: { query } });
const asBob = await call('/api/documents/search', { method: 'POST', token: bob, json: { query } });
check('alice\'s search reaches her upload', asAlice.body.results?.some((r) => r.source === 'upload'));
check('bob\'s search never returns uploads', asBob.body.results?.every((r) => r.source === 'corpus'));

check('bob cannot delete alice\'s document', (await call(`/api/documents/${docId}`, { method: 'DELETE', token: bob })).status === 404);
check('alice can delete it', (await call(`/api/documents/${docId}`, { method: 'DELETE', token: alice })).status === 200);
check('alice lists 0 afterwards', (await call('/api/documents', { token: alice })).body.documents?.length === 0);