import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFacts, buildRegressionCase } from '../src/eval/regression.js';

const known = new Set(['refund-policy', 'support-sla']);
const form = { behavior: 'answer', category: 'moderate', expected_answer: 'Within 30 days.', facts: '30 days | thirty days', gold_docs: ['refund-policy'] };
const build = (body) => buildRegressionCase({ question: 'q?', body, knownSlugs: known });

test('parseFacts reads one fact per line with | between wordings', () => {
  assert.deepEqual(parseFacts('2 hours | two hours\nSeverity 2\n\n'), [['2 hours', 'two hours'], ['Severity 2']]);
});

test('parseFacts caps the number of facts and wordings', () => {
  assert.equal(parseFacts(Array.from({ length: 12 }, (_, i) => `f${i}`).join('\n')).length, 8);
  assert.equal(parseFacts('a|b|c|d|e|f|g')[0].length, 5);
});

test('builds a case in the questions.json format', () => {
  const r = build(form);
  assert.deepEqual(r.case.required_facts, [['30 days', 'thirty days']]);
  assert.deepEqual(r.case.gold_docs, ['refund-policy']);
  assert.equal(r.case.behavior, 'answer');
});

test('asks for each missing piece in plain words', () => {
  assert.match(build({ ...form, expected_answer: ' ' }).error, /correct answer/i);
  assert.match(build({ ...form, facts: '' }).error, /fact/i);
  assert.match(build({ ...form, gold_docs: [] }).error, /document/i);
});

test('rejects documents that are not in the sample handbook', () => {
  assert.match(build({ ...form, gold_docs: ['my-upload'] }).error, /sample handbook/);
});

test('an abstain case is always unanswerable and carries no facts or documents', () => {
  const r = build({ behavior: 'abstain', category: 'easy', expected_answer: 'Not covered.', facts: 'x', gold_docs: ['refund-policy'] });
  assert.equal(r.case.category, 'unanswerable');
  assert.deepEqual(r.case.required_facts, []);
  assert.deepEqual(r.case.gold_docs, []);
});

test('an answerable question cannot be filed as unanswerable', () => {
  assert.ok(build({ ...form, category: 'unanswerable' }).error);
});