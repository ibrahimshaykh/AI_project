import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createChecker } from '../check.js';

const { check } = createChecker(JSON.parse(readFileSync(new URL('../model.json', import.meta.url))));

// The SCAM and REAL samples of tests/test_scamshield.py.
const SCAM = [
  'Data Entry Clerk - Work From Home',
  'Earn $5000 weekly from home. No experience needed. Easy money. Apply using the link below, email your CV and a small registration fee to start immediately.',
  'No experience required. Must have internet.',
  'Unlimited income, daily cash',
].join(' ');
const REAL = [
  'Senior Software Engineer',
  'We are a software company building analytics tools for hospitals.',
  'Design and maintain Python services, review code and mentor junior engineers as part of an agile team.',
  '5 years of Python, SQL, Git. Degree in computer science or equivalent.',
  'Health insurance, paid time off, retirement plan',
].join(' ');

test('scam sample', () => {
  assert.equal(check(SCAM).verdict, 'Likely scam');
});

test('real sample', () => {
  const r = check(REAL);
  assert.equal(r.verdict, 'Looks real');
  assert.equal(r.decidedBy, 'model');
  assert.deepEqual(r.redFlags, []);
});

test('a fee flag forces the verdict', () => {
  const r = check('Great job, just pay a registration fee of $30 to start');
  assert.equal(r.verdict, 'Likely scam');
  assert.equal(r.decidedBy, 'red_flags');
  assert.equal(typeof r.fraudProbability, 'number');
  assert.ok(Array.isArray(r.raised) && Array.isArray(r.lowered));
});

test('other flags never change the verdict', () => {
  const r = check(`${REAL} Message me on Telegram.`);
  assert.equal(r.verdict, 'Looks real');
  assert.equal(r.decidedBy, 'model');
  assert.deepEqual(r.redFlags.map((f) => f.id), ['offplatform_contact']);
});

test('unreadable or non-English text is Unclear', () => {
  for (const text of [
    '', '🙂🙂🙂', 'Trabajo desde casa', 'اردو متن', undefined, null,
    'Buscamos un ingeniero de software con experiencia en la empresa para trabajar desde casa.',
    'Nous recherchons un développeur pour notre entreprise à Paris, avec une expérience de deux ans.',
    'Wir suchen einen Entwickler für unser Team in Berlin mit Erfahrung in der Softwareentwicklung.',
    'ہمیں اپنی کمپنی کے لیے ایک تجربہ کار سافٹ ویئر انجینئر کی ضرورت ہے Python',
  ]) {
    const r = check(text);
    assert.equal(r.verdict, 'Unclear', String(text));
    assert.equal(r.decidedBy, 'none');
    assert.deepEqual(r.redFlags, []);
  }
});

test('English keyword lists and place names are not mistaken for another language', () => {
  for (const text of ['Senior Software Engineer. Python, SQL, Git.', 'Sales Manager, La Jolla, de Anza office']) {
    assert.notEqual(check(text).verdict, 'Unclear', text);
  }
});
