// Copies the shared core into the extension and the MCP server. Run after any change in core/:
//   node scripts/sync_core.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const core = new URL('../core/', import.meta.url);
const files = readdirSync(core).filter((name) => name.endsWith('.js') || name === 'model.json');

for (const target of ['extension/core/', 'mcp/core/']) {
  const folder = new URL(`../${target}`, import.meta.url);
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder)) { // so removed files do not linger
    if (!files.includes(name)) rmSync(new URL(name, folder), { recursive: true, force: true });
  }
  // Only changed files are written: this also runs while tests are loading the copies.
  for (const name of files) {
    const source = readFileSync(new URL(name, core));
    const copy = new URL(name, folder);
    if (!existsSync(copy) || !readFileSync(copy).equals(source)) writeFileSync(copy, source);
  }
  console.log(`${target}: ${files.join(', ')}`);
}
