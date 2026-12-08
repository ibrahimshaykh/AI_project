// Guards a forgotten `node scripts/sync_core.mjs`: this test never runs the sync itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const core = new URL('../', import.meta.url);
const copy = new URL('../../extension/core/', import.meta.url);
const shipped = (name) => name.endsWith('.js') || name === 'model.json';

test('extension/core holds exactly the shipped core files', () => {
  assert.ok(existsSync(copy), 'run: node scripts/sync_core.mjs');
  assert.deepEqual(readdirSync(copy).sort(), readdirSync(core).filter(shipped).sort());
});

test('every file in extension/core is byte-identical to core', () => {
  assert.ok(existsSync(copy), 'run: node scripts/sync_core.mjs');
  for (const name of readdirSync(copy)) {
    assert.ok(
      readFileSync(new URL(name, copy)).equals(readFileSync(new URL(name, core))),
      `${name} is stale; run: node scripts/sync_core.mjs`,
    );
  }
});
