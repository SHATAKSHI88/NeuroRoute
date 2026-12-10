import test from 'node:test';
import assert from 'node:assert/strict';
import { factMatches, checkFacts } from '../src/eval/normalize.js';

test('no-break and narrow no-break spaces count as ordinary spaces', () => {
  assert.equal(factMatches('Report it within 2 hours.', '2 hours'), true);
  assert.equal(factMatches('Report it within 2 hours.', '2 hours'), true);
});

test('case and curly apostrophes do not matter', () => {
  assert.equal(factMatches('It isn’t PAID out.', "isn't paid"), true);
});

test('facts match whole words only', () => {
  assert.equal(factMatches('about 120 days', '12'), false);
  assert.equal(factMatches('There are 12 public holidays', '12'), true);
  assert.equal(factMatches('The fee is $80 per user', '$8'), false);
});

test('thousands separators are ignored in both directions', () => {
  assert.equal(factMatches('Above $1000 you need a director', '$1,000'), true);
  assert.equal(factMatches('Above $1,000 you need a director', '$1000'), true);
});

test('all kinds of dashes are the same', () => {
  assert.equal(factMatches('It is read‑only for 30 days', 'read-only'), true);
  assert.equal(factMatches('Mon–Fri', 'mon-fri'), true);
});

test('checkFacts accepts any alternative and reports what is missing', () => {
  const r = checkFacts('Reports are due within two hours.', [['2 hours', 'two hours'], 'security@quillmark.example']);
  assert.equal(r.foundCount, 1);
  assert.equal(r.allFound, false);
  assert.equal(r.results[1].found, false);
  assert.equal(checkFacts('anything', []).allFound, true);
});
test('a space before a percent sign is ignored', () => {
  assert.equal(factMatches('You get a 25 % credit', '25%'), true);
  assert.equal(factMatches('You get a 25% credit', '25%'), true);
});
