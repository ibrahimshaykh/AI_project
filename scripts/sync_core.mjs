// Copies the shared core into the extension and the MCP server. Run after any change in core/:
//   node scripts/sync_core.mjs
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const core = new URL('../core/', import.meta.url);
const files = readdirSync(core).filter((name) => name.endsWith('.js') || name === 'model.json');

for (const target of ['extension/core/', 'mcp/core/']) {
  const folder = new URL(`../${target}`, import.meta.url);
  rmSync(folder, { recursive: true, force: true }); // so removed files do not linger
  mkdirSync(folder, { recursive: true });
  for (const name of files) copyFileSync(new URL(name, core), new URL(name, folder));
  console.log(`${target}: ${files.join(', ')}`);
}
