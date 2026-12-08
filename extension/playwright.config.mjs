import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  outputDir: '../.playwright-mcp/test-results',
  workers: 1,
});
