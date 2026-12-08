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

To run it from a copy of this repository instead, run `npm install` in the `mcp` folder, then use
`"command": "node"` with `"args": ["/full/path/to/mcp/bin/stdio.js"]`.

## Tool

| Input | Type | Limit |
|---|---|---|
| `text` | string, the job posting | 50,000 characters |

The reply has a readable text block and the same result as structured data (`verdict`, `decidedBy`,
`fraudProbability`, `confidence`, `raised`, `lowered`, `redFlags`). `decidedBy` is `red_flags` when a
demand such as a fee settled the verdict, whatever the model estimated. When `confidence` is 0 the
model did not score the text, so ignore `fraudProbability`.

## Development

From the repository root:

```bash
node scripts/sync_core.mjs        # after any change in core/
node --test mcp/test/*.test.js
```
