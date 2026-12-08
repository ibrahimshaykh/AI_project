// Syncs the shared core, then zips the extension's runtime files for the Chrome Web Store:
//   node scripts/pack_extension.mjs   ->   release/scamshield-extension-<version>.zip
// Only what is listed here goes in: no tests, node_modules, package files or config.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

await import('./sync_core.mjs');

const extension = new URL('../extension/', import.meta.url);
const FOLDERS = ['core', 'ui', 'content', 'icons'];
const MAX_BYTES = 2 * 1024 * 1024;

// File paths under a folder, with forward slashes, as a zip wants them. Hidden files are skipped.
const walk = (folder) => readdirSync(new URL(folder, extension), { withFileTypes: true })
  .filter((entry) => !entry.name.startsWith('.'))
  .flatMap((entry) => (entry.isDirectory()
    ? walk(`${folder}${entry.name}/`)
    : [`${folder}${entry.name}`]));

const names = [
  ...readdirSync(extension, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^(?:manifest\.json|popup\.html|[^.].*\.js)$/.test(entry.name))
    .map((entry) => entry.name),
  ...FOLDERS.flatMap((folder) => walk(`${folder}/`)),
].sort();

// A plain zip (deflate, no zip64), enough for a handful of small files. Dates are fixed, so the
// same files always give the same zip.
const locals = [];
const central = [];
let offset = 0;
for (const name of names) {
  const data = readFileSync(new URL(name, extension));
  const packed = deflateRawSync(data, { level: 9 });
  const path = Buffer.from(name);
  const shared = Buffer.alloc(26); // the fields both headers have
  shared.writeUInt16LE(20, 0); // version needed
  shared.writeUInt16LE(0x0800, 2); // names are UTF-8
  shared.writeUInt16LE(8, 4); // deflate
  shared.writeUInt16LE(0x21, 8); // 1 January 1980
  shared.writeUInt32LE(crc32(data), 10);
  shared.writeUInt32LE(packed.length, 14);
  shared.writeUInt32LE(data.length, 18);
  shared.writeUInt16LE(path.length, 22);

  const local = Buffer.alloc(4);
  local.writeUInt32LE(0x04034b50);
  locals.push(local, shared, path, packed);

  const start = Buffer.alloc(6);
  start.writeUInt32LE(0x02014b50);
  start.writeUInt16LE(20, 4); // version made by
  const rest = Buffer.alloc(14);
  rest.writeUInt32LE(offset, 10);
  central.push(start, shared, rest, path);

  offset += local.length + shared.length + path.length + packed.length;
}
const directory = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50);
end.writeUInt16LE(names.length, 8);
end.writeUInt16LE(names.length, 10);
end.writeUInt32LE(directory.length, 12);
end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...locals, directory, end]);

for (const needed of ['manifest.json', 'core/model.json']) {
  if (!names.includes(needed)) throw new Error(`${needed} is missing from extension/`);
}
if (zip.length >= MAX_BYTES) throw new Error(`The zip is ${zip.length} bytes; the limit is ${MAX_BYTES}.`);

const { version } = JSON.parse(readFileSync(new URL('manifest.json', extension)));
const release = new URL('../release/', import.meta.url);
mkdirSync(release, { recursive: true });
const output = new URL(`scamshield-extension-${version}.zip`, release);
writeFileSync(output, zip);

console.log(names.map((name) => `  ${name}`).join('\n'));
console.log(`${fileURLToPath(output)}: ${names.length} files, ${(zip.length / 1024).toFixed(0)} KB`);
