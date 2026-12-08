// Runs every test suite, stopping at the first failure:
//   node scripts/test_all.mjs
// Needs: the Python requirements and pytest, data/fake_job_postings.csv, `npm install` in
// extension/ and mcp/, `npx playwright install chromium` in extension/, and a free port 8788.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Everything is started through node or python directly, never through a shell, so this works the
// same on Windows (where npx is a .cmd file that cannot be spawned as a program).
const node = process.execPath;
// One test file at a time: an mcp test plants a file in mcp/core, which a core test inspects.
// The patterns are expanded by node itself.
const nodeTest = (folder) => ['--test', '--test-concurrency=1', `${folder}/test/*.test.js`];

const suites = [
  ['Python app tests', 'python', ['-m', 'tests.test_scamshield']],
  ['Model export tests', 'python', ['-m', 'pytest', 'tests/test_export_model.py']],
  ['Shared core tests', node, nodeTest('core')],
  ['MCP server tests', node, nodeTest('mcp')],
  // as `npx playwright test` in extension/, where its config is
  ['Chrome extension tests', node, ['node_modules/@playwright/test/cli.js', 'test'], 'extension'],
];

for (const [name, command, args, folder = '.'] of suites) {
  console.log(`\n=== ${name} ===`);
  const { status, signal, error } = spawnSync(command, args, {
    cwd: fileURLToPath(new URL(`../${folder}/`, import.meta.url)),
    stdio: 'inherit',
  });
  if (status !== 0) {
    console.error(`\nFAILED: ${name} (${error?.message ?? signal ?? `exit code ${status}`})`);
    process.exit(status || 1);
  }
}
console.log(`\nAll ${suites.length} test suites passed.`);
