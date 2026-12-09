import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkDocument } from '../src/rag/chunker.js';

test('each ## section becomes its own chunk with its heading', () => {
  const text = '## Refund window\nYou may return items within 30 days.\n\n## Shipping\nStandard shipping takes 5 days.';
  const chunks = chunkDocument({ title: 'Refunds', text });
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].heading, 'Refund window');
  assert.ok(chunks[0].embedText.startsWith('Refunds > Refund window'));
  assert.equal(chunks[1].idx, 1);
});

test('a long paragraph is split and chunks stay near the size limit', () => {
  const text = 'This is a sentence about policy details. '.repeat(120); // one paragraph, about 4900 characters
  const chunks = chunkDocument({ title: 'T', text });
  assert.ok(chunks.length >= 4);
  for (const c of chunks) assert.ok(c.text.length <= 1200);
});

test('consecutive chunks inside one section overlap', () => {
  const para = (n) => `Paragraph ${n}. ` + Array.from({ length: 100 }, (_, i) => `w${n}x${i}`).join(' ');
  const text = [1, 2, 3, 4].map(para).join('\n\n');
  const chunks = chunkDocument({ title: 'T', text });
  assert.ok(chunks.length >= 2);
  assert.ok(chunks[1].text.includes(chunks[0].text.slice(-100)));
});

test('empty or whitespace-only text gives no chunks', () => {
  assert.deepEqual(chunkDocument({ title: 'T', text: '  \n\n ' }), []);
});