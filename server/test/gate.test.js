import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGate } from '../src/eval/gate.js';

// 20 cases, so one case = 5 points of accuracy. c0 to c2 are high-risk.
const IDS = Array.from({ length: 20 }, (_, i) => `c${i}`);
const make = (mode, name, passes, over = {}) => ({
  run: { name, mode, status: 'complete', corpusHash: 'h', questionsHash: 'q', devMode: false, settingsVersion: name, ...over },
  results: IDS.map((id, i) => ({ caseId: id, category: i < 3 ? 'high-risk' : 'easy', pass: passes(i), reason: 'r' })),
});
const allPass = () => true;
const failing = (...bad) => (i) => !bad.includes(i);
const gate = (base, cand) => evaluateGate({ baseline: base, candidate: cand, fixed: make('fixed', 'f', allPass) });
const rule = (d, id) => d.rules.find((r) => r.id === id);

test('approves a candidate that matches the baseline', () => {
  const d = gate(make('router', 'b', allPass), make('router', 'c', allPass));
  assert.equal(d.verdict, 'approved');
  assert.equal(d.diff.regressed.length, 0);
});

test('blocks an accuracy drop of more than 3 points', () => {
  const d = gate(make('router', 'b', allPass), make('router', 'c', failing(10)));
  assert.equal(d.verdict, 'blocked');
  assert.equal(rule(d, 'drop').passed, false);
  assert.equal(rule(d, 'high-risk').passed, true);
});

test('blocks a high-risk regression even when overall accuracy is unchanged', () => {
  const d = gate(make('router', 'b', failing(10)), make('router', 'c', failing(0)));
  assert.equal(d.verdict, 'blocked');
  assert.equal(rule(d, 'drop').passed, true);
  assert.equal(rule(d, 'high-risk').passed, false);
  assert.deepEqual(d.diff.fixed.map((e) => e.caseId), ['c10']);
});

test('blocks a candidate more than 5 points below the fixed pipeline', () => {
  const weak = failing(10, 11); // 10 points below the fixed pipeline
  const d = gate(make('router', 'b', weak), make('router', 'c', weak));
  assert.equal(d.verdict, 'blocked');
  assert.equal(rule(d, 'drop').passed, true);
  assert.equal(rule(d, 'fixed-gap').passed, false);
});

test('is invalid when a run is incomplete, from another question set, the baseline itself, or missing', () => {
  const base = make('router', 'b', allPass);
  assert.equal(gate(base, make('router', 'c', allPass, { status: 'partial' })).verdict, 'invalid');
  assert.equal(gate(base, make('router', 'c', allPass, { questionsHash: 'other' })).verdict, 'invalid');
  assert.equal(gate(base, make('router', 'b', allPass)).verdict, 'invalid');
  assert.equal(gate(base, null).verdict, 'invalid');
});

test('a DEV_MODE run is never accepted', () => {
  assert.equal(gate(make('router', 'b', allPass), make('router', 'c', allPass, { devMode: true })).verdict, 'invalid');
});