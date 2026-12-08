# ScamShield MCP server

Lets an AI assistant check a job posting for signs of a scam. It gives the assistant one tool,
`check_job_posting`, which returns a verdict (Likely scam, Looks real or Unclear), the model's fraud
estimate, any red flags and the words that raised the score.

The check runs on your computer: this server makes no network requests and stores nothing. Your
assistant still sees the text you give it, under that assistant's own privacy terms.

This is decision support, not proof. The model reads English only. Check the employer yourself before
sharing money or documents.

## Set up

You need Node.js 22 or newer.

Once the package is published on npm, add this to your MCP client's configuration (for example
`claude_desktop_config.json` in Claude Desktop):

```json
{
  "mcpServers": {
    "scamshield": {
      "command": "npx",
      "args": ["-y", "scamshield-mcp"]
    }
  }
}
```

In Claude Code:

```bash
claude mcp add scamshield -- npx -y scamshield-mcp
```

On Windows (not WSL), `npx` needs a wrapper:

```bat
claude mcp add scamshield -- cmd /c npx -y scamshield-mcp
```

Run it outside this repository's `mcp` folder, where `npx` would use the local package instead of the
published one. To check that it works, ask Claude to check a posting with ScamShield.

To run it from a copy of this repository instead, run `npm install` in the `mcp` folder, then use
`"command": "node"` with `"args": ["/full/path/to/mcp/bin/stdio.js"]`. In Claude Code, use a name of
its own so it does not clash with the published one (`claude mcp remove scamshield-local` takes it away
again):

```bash
claude mcp add scamshield-local -- node /full/path/to/mcp/bin/stdio.js
```

## Tool

| Input | Type | Limit |
|---|---|---|
| `text` | string, the job posting | 50,000 characters |

Longer text is rejected with an error, not cut short. This limit belongs to the MCP server only: the
ScamShield Chrome extension has no limit. Send the full posting with its line breaks kept, because
some red flags depend on lines.

The reply has a readable text block and the same result as structured data (`verdict`, `decidedBy`,
`fraudProbability`, `confidence`, `raised`, `lowered`, `redFlags`). `decidedBy` is `red_flags` when a
demand such as a fee settled the verdict, whatever the model estimated. When `confidence` is 0 the
model did not score the text, so ignore `fraudProbability`.

## Online server (not deployed yet)

`worker/` holds the same tool as a Cloudflare Worker, for clients that connect to a URL instead of
running a program. With this one the posting text leaves your computer and is processed on
Cloudflare; the Worker does not log or store it.
Privacy page: https://scamshield-privacy.pages.dev

| Request | Answer |
|---|---|
| `POST /mcp` | MCP over streamable HTTP: stateless, one JSON-RPC message per request, JSON reply |
| `GET /` | one line about the server, with the privacy link |
| body over 200 KB | 413 |
| a JSON-RPC batch (array) | 400 |
| any request with an `Origin` header | 403: web pages are not supported clients |
| other methods or paths | 405 or 404 |

There is no sign-in and no rate limit. On the Workers free plan (10 ms of CPU per request) the first
request after a quiet spell and very long postings may fail with error 1102.

To try it on your own computer (nothing is uploaded), run this in the `mcp` folder, then connect to
`http://localhost:8788/mcp`:

```bash
npx wrangler dev --local --port 8788 --config worker/wrangler.toml
```

Start wrangler in `mcp` or `mcp/worker`: it first copies the shared core, and fails elsewhere.

## Development

From the repository root:

```bash
node scripts/sync_core.mjs        # after any change in core/
node --test mcp/test/*.test.js    # needs `npm install` in mcp/; uses port 8788
```
