import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { NAME } from '../brand.js';
import { cleanText, createModel } from '../model.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
const model = createModel(load('model.json'));
const cases = load('parity_cases.json');

test('matches Python on every parity case', () => {
  assert.ok(cases.length >= 500);
  for (const c of cases) {
    const r = model.score(c.text);
    const where = JSON.stringify(c.text.slice(0, 80));
    assert.equal(r.label, c.label, where);
    assert.ok(Math.abs(r.fraudProbability - c.fraud_probability) < 1e-6, where);
    assert.deepEqual(r.raised, c.raised, where);
    assert.deepEqual(r.lowered, c.lowered, where);
    const confidence = { Fraudulent: r.fraudProbability, Real: 1 - r.fraudProbability, Unclear: 0 };
    assert.equal(r.confidence, confidence[r.label], where);
  }
});

test('cleanText matches Python rules', () => {
  assert.equal(cleanText('Visit http://x.com NOW!!'), 'visit now');
  assert.equal(cleanText(''), '');
  // Only "www." starts a URL, not "www" followed by anything.
  assert.equal(cleanText('Awww what a job'), 'awww what a job');
  // Python's whitespace ends a URL; JavaScript's \s disagrees on these two characters.
  assert.equal(cleanText('http://x\u0085earn'), 'earn');
  assert.equal(cleanText('http://x\ufeffearn'), '');
});

test('text with no known words is Unclear', () => {
  assert.deepEqual(model.score('!!!'), {
    label: 'Unclear', fraudProbability: 0, confidence: 0, raised: [], lowered: [],
  });
});

test('25,000-character text scores in under 50 ms', () => {
  const long = cases.reduce((a, b) => (b.text.length === 25000 ? b : a)).text;
  assert.equal(long.length, 25000);
  const start = performance.now();
  model.score(long);
  const ms = performance.now() - start;
  assert.ok(ms < 50, `${ms.toFixed(1)} ms`);
});

test('public name', () => {
  assert.equal(NAME, 'ScamShield');
});
