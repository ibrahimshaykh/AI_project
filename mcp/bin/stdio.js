#!/usr/bin/env node
// Local MCP server over stdio. stdout belongs to the protocol: log only with console.error.
import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createChecker } from '../core/check.js';
import { registerTools } from '../src/tool.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));

const { name, version } = readJson('../package.json');
const server = new McpServer({ name, version });
registerTools(server, createChecker(readJson('../core/model.json')));
await server.connect(new StdioServerTransport());
