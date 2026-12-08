// ScamShield as an online MCP server (Cloudflare Workers), over stateless streamable HTTP.
// Privacy: request bodies and posting text are never logged or stored. Do not add logging here.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { readRequestBody, requestBodyTooLargeMessage } from '@modelcontextprotocol/sdk/server/requestBody.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { NAME } from '../core/brand.js';
import { createChecker } from '../core/check.js';
import model from '../core/model.json';
import pkg from '../package.json';
import { registerTools } from '../src/tool.js';

const PRIVACY_URL = 'https://scamshield-privacy.pages.dev';
const MAX_BODY_BYTES = 200 * 1024;

const checker = createChecker(model); // once per isolate, not per request

const reply = (status, text, headers) => new Response(`${text}\n`, {
  status,
  headers: { 'content-type': 'text/plain; charset=utf-8', ...headers },
});

const rpcError = (status, code, message) => Response.json(
  { jsonrpc: '2.0', error: { code, message }, id: null },
  { status },
);

// Stateless: a new server and transport for every request, so nothing is shared between callers.
async function handleMcp(request) {
  // The body is read and parsed here, to refuse batches. The transport then checks neither.
  const body = await readRequestBody(request, MAX_BODY_BYTES); // stops reading at the limit
  if (body.tooLarge) return rpcError(413, -32000, requestBodyTooLargeMessage(MAX_BODY_BYTES));
  let parsedBody;
  try {
    parsedBody = JSON.parse(body.text);
  } catch {
    return rpcError(400, -32700, 'Parse error: Invalid JSON');
  }
  // A batch multiplies the work of one request, and one that cancels its own call is never answered.
  if (Array.isArray(parsedBody)) return rpcError(400, -32600, 'Invalid Request: batches are not supported');

  const server = new McpServer({ name: pkg.name, version: pkg.version });
  registerTools(server, checker);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request, { parsedBody });
  } finally {
    await server.close();
  }
}

export default {
  async fetch(request) {
    // Only browsers send Origin, and web pages are not supported clients.
    if (request.headers.has('origin')) return reply(403, 'Browser requests are not supported.');
    const { pathname } = new URL(request.url);
    if (pathname !== '/' && pathname !== '/mcp') return reply(404, 'Not found.');
    // No sessions and no server-sent messages, so MCP needs nothing but POST.
    const allowed = pathname === '/' ? 'GET' : 'POST';
    if (request.method !== allowed) return reply(405, 'Method not allowed.', { allow: allowed });
    if (pathname === '/') {
      return reply(200, `${NAME} MCP server: check a job posting for signs of a scam (POST /mcp). Privacy: ${PRIVACY_URL}`);
    }
    try {
      return await handleMcp(request);
    } catch {
      return reply(500, 'Internal error.'); // no details: they could quote the request
    }
  },
};
