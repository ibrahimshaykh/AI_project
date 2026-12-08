// The Worker under `wrangler dev --local`: nothing is uploaded and no account is contacted.
// Run: node --test mcp/test/*.test.js
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const PORT = 8788;
const BASE = `http://localhost:${PORT}`;
const MCP = `${BASE}/mcp`;
const PRIVACY_URL = 'https://scamshield-privacy.pages.dev';
const LIMIT = 200 * 1024;
const SENTINEL = 'zzsentinelzz'; // sent in bodies; must never show up in the Worker's output
const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

// The SCAM and REAL samples of core/test/check.test.js.
const SCAM = 'Data Entry Clerk - Work From Home Earn $5000 weekly from home. No experience needed. '
  + 'Easy money. Apply using the link below, email your CV and a small registration fee to start '
  + 'immediately. No experience required. Must have internet. Unlimited income, daily cash';
const REAL = 'Senior Software Engineer We are a software company building analytics tools for '
  + 'hospitals. Design and maintain Python services, review code and mentor junior engineers as '
  + 'part of an agile team. 5 years of Python, SQL, Git. Degree in computer science or equivalent. '
  + 'Health insurance, paid time off, retirement plan';

const listening = () => new Promise((resolve) => {
  const socket = connect(PORT, 'localhost');
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

let wrangler;
let output = '';
const client = new Client({ name: 'test', version: '1' });

function stop() {
  if (!wrangler?.pid || wrangler.exitCode !== null) return;
  // wrangler starts workerd and esbuild as children: end the whole tree.
  if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(wrangler.pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(-wrangler.pid, 'SIGKILL');
}

before(async () => {
  assert.equal(await listening(), false, `port ${PORT} is already in use`);
  const mcpFolder = fileURLToPath(new URL('..', import.meta.url));
  wrangler = spawn(process.execPath, [
    'node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--port', String(PORT),
    '--config', 'worker/wrangler.toml',
  ], {
    cwd: mcpFolder,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  process.once('exit', stop);
  await new Promise((resolve, reject) => {
    const read = (chunk) => {
      output += chunk;
      if (output.includes('Ready on')) resolve();
    };
    wrangler.stdout.on('data', read);
    wrangler.stderr.on('data', read);
    wrangler.once('exit', (code) => reject(new Error(`wrangler exited with ${code}:\n${output}`)));
  });
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP)));
}, { timeout: 90_000 });

after(async () => {
  await client.close();
  const closed = wrangler?.exitCode === null ? once(wrangler, 'close') : null;
  stop();
  await closed;
  assert.equal(await listening(), false, `something is still listening on port ${PORT}`);
}, { timeout: 30_000 });

const call = (text) => client.callTool({ name: 'check_job_posting', arguments: { text } });
const post = (body, init = {}) => fetch(MCP, { method: 'POST', headers: HEADERS, body, ...init });
const rpc = (text) => JSON.stringify({
  jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_job_posting', arguments: { text } },
});

test('GET / is one line of plain text with the privacy link', async () => {
  const response = await fetch(`${BASE}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain/);
  const text = await response.text();
  assert.match(text, /^ScamShield\b[^\n]*\n?$/);
  assert.ok(text.includes(PRIVACY_URL), text);
});

test('check_job_posting over streamable HTTP', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name), ['check_job_posting']);
  const real = await call(REAL);
  assert.equal(real.structuredContent.verdict, 'Looks real');
  assert.match(real.content[0].text, /^ScamShield verdict: Looks real\n/);
  assert.equal((await call(`${SCAM} ${SENTINEL}`)).structuredContent.verdict, 'Likely scam');
});

test('requests are independent: no session, a JSON reply, no initialize needed', async () => {
  const response = await post(rpc(REAL));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/json/);
  assert.equal(response.headers.get('mcp-session-id'), null);
  assert.equal((await response.json()).result.structuredContent.verdict, 'Looks real');
});

test('only POST on /mcp and GET on / are allowed', async () => {
  const refused = [['/mcp', 'GET'], ['/mcp', 'DELETE'], ['/mcp', 'PUT'], ['/mcp', 'OPTIONS'], ['/', 'POST'], ['/', 'DELETE']];
  for (const [path, method] of refused) {
    const response = await fetch(`${BASE}${path}`, { method, headers: { accept: 'text/event-stream' } });
    assert.equal(response.status, 405, `${method} ${path}`);
    assert.equal(response.headers.get('allow'), path === '/' ? 'GET' : 'POST');
    await response.body?.cancel();
  }
  assert.equal((await fetch(`${BASE}/other`)).status, 404);
});

test('a body over 200 KB gets 413, with or without a Content-Length', async () => {
  const big = `{"${SENTINEL}":"${'a'.repeat(LIMIT)}`; // not valid JSON: refused before parsing
  assert.equal((await post(big)).status, 413);
  const streamed = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(big));
      controller.close();
    },
  });
  assert.equal((await post(streamed, { duplex: 'half' })).status, 413);
  const empty = rpc('');
  const largest = rpc('a'.repeat(LIMIT - empty.length));
  assert.equal(largest.length, LIMIT);
  assert.equal((await post(largest)).status, 200);
});

test('malformed input gets a clean error, never a stack trace', async () => {
  for (const body of [`{"text": "${SENTINEL}`, SENTINEL, '', `{"${SENTINEL}": 1}`, 'null']) {
    const response = await post(body);
    assert.equal(response.status, 400, body);
    const text = await response.text();
    assert.equal(JSON.parse(text).error.code, -32700, text);
    assert.doesNotMatch(text, /\bat \S+ \(|node_modules|\.js:\d|zzsentinelzz/);
  }
  assert.equal((await call(REAL)).structuredContent.verdict, 'Looks real');
});

test('request bodies and posting text are neither logged nor stored', () => {
  assert.ok(!output.includes(SENTINEL), 'posting text reached the Worker output');
  assert.doesNotMatch(output, /Senior Software Engineer|registration fee/);
  const source = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bconsole\./);
  const config = readFileSync(new URL('../worker/wrangler.toml', import.meta.url), 'utf8');
  assert.match(config, /^logpush = false$/m);
  assert.match(config, /^\[observability\]\r?\nenabled = false$/m);
  // No storage or log binding of any kind.
  assert.doesNotMatch(config, /kv_namespaces|r2_buckets|d1_databases|durable_objects|tail_consumers|analytics_engine/);
});
