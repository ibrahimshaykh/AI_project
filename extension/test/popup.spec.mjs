// Loads the unpacked extension in Playwright's bundled Chromium (installed Chrome 137+ ignores
// --load-extension). Run from extension/: npx playwright test
import { test as base, expect, chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NAME } from '../../core/brand.js';

const EXTENSION = fileURLToPath(new URL('..', import.meta.url));
const SHOTS = fileURLToPath(new URL('../../.playwright-mcp/', import.meta.url));

// The SCAM sample of core/test/check.test.js.
const SCAM = 'Data Entry Clerk - Work From Home Earn $5000 weekly from home. No experience needed. Easy money. Apply using the link below, email your CV and a small registration fee to start immediately. No experience required. Must have internet. Unlimited income, daily cash';
const REAL = 'Senior Software Engineer. We are a software company building analytics tools for hospitals. Design and maintain Python services, review code and mentor junior engineers as part of an agile team. 5 years of Python, SQL, Git. Degree in computer science or equivalent. Health insurance, paid time off, retirement plan';
const HOSTILE = '<img src=x onerror=alert(1)>';
const NOT_ENOUGH = 'not enough readable English text';

const test = base.extend({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    // The worker is reported before its script has finished running.
    await expect.poll(() => worker.evaluate(() => typeof globalThis.handleMenuClick)).toBe('function');
    await use(worker);
  },
  // Opens the popup page in a tab; any dialog, page error or non-extension request fails the test.
  openPopup: async ({ context, worker }, use) => {
    const problems = [];
    context.on('request', (request) => {
      if (!request.url().startsWith('chrome-extension://')) problems.push(request.url());
    });
    await use(async () => {
      const page = await context.newPage();
      await page.setViewportSize({ width: 380, height: 600 });
      page.on('dialog', (dialog) => { problems.push(`dialog ${dialog.message()}`); dialog.dismiss(); });
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
      await page.goto(`chrome-extension://${worker.url().split('/')[2]}/popup.html`);
      return page;
    });
    expect(problems).toEqual([]);
  },
});

const box = (page) => page.getByLabel('Job posting text');
const verdict = (page) => page.locator('#result .ss-verdict');
const lastResult = (worker) => worker.evaluate(async () => (await chrome.storage.local.get('lastResult')).lastResult);

async function check(page, text) {
  await box(page).fill(text);
  await page.getByRole('button', { name: 'Check' }).click();
}

test('manifest asks only for contextMenus and storage', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.name).toBe(NAME);
  expect(manifest.permissions).toEqual(['contextMenus', 'storage']);
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.background.type).toBe('module');
});

test('pasting the scam sample gives Likely scam and is remembered', async ({ openPopup, worker }) => {
  const page = await openPopup();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NAME);
  await page.screenshot({ path: `${SHOTS}popup-empty.png` });
  await check(page, SCAM);
  await expect(verdict(page)).toHaveText('Likely scam');
  await expect(page.locator('#result')).toContainText('Decided by red flags');
  await expect(page.locator('#result')).toContainText('Asks you to pay money');
  await expect(page.locator('#result')).toContainText(/\d%/);
  await page.screenshot({ path: `${SHOTS}popup-scam.png`, fullPage: true });
  expect((await lastResult(worker)).text).toBe(SCAM);

  const again = await openPopup();
  await expect(box(again)).toHaveValue(SCAM);
  await expect(verdict(again)).toHaveText('Likely scam');
});

test('a genuine posting shows the model estimate and its words', async ({ openPopup }) => {
  const page = await openPopup();
  await check(page, REAL);
  await expect(verdict(page)).toHaveText('Looks real');
  await expect(page.locator('#result')).toContainText(/fraud estimate: .*%/i);
  await expect(page.locator('#result')).toContainText('Words that lowered the score');
  await expect(page.locator('#result')).not.toContainText('red flags');
  await page.screenshot({ path: `${SHOTS}popup-real.png`, fullPage: true });
});

test('unreadable text gets no percentage', async ({ openPopup }) => {
  const page = await openPopup();
  await check(page, 'Se busca vendedor. Buen sueldo.');
  await expect(verdict(page)).toHaveText('Unclear');
  await expect(page.locator('#result')).toContainText(NOT_ENOUGH);
  await expect(page.locator('#result')).not.toContainText('%');
  await page.screenshot({ path: `${SHOTS}popup-unclear.png`, fullPage: true });
});

test('an empty box asks for text and stores nothing', async ({ openPopup, worker }) => {
  const page = await openPopup();
  await check(page, '   ');
  await expect(page.locator('#result')).toContainText('Paste a job posting first');
  expect(await lastResult(worker)).toBeUndefined();
});

test('typed HTML stays text and never runs', async ({ openPopup }) => {
  const page = await openPopup();
  await check(page, HOSTILE);
  await expect(verdict(page)).toBeVisible();
  await expect(box(page)).toHaveValue(HOSTILE);
  await expect(page.locator('img')).toHaveCount(0);

  // Every string a result can carry is written as text.
  await page.evaluate(async (hostile) => {
    const { renderResult } = await import('./ui/result.js');
    renderResult(document.getElementById('result'), {
      verdict: 'Likely scam', decidedBy: 'red_flags', fraudProbability: 0.5, confidence: 0.5,
      raised: [hostile], lowered: [hostile],
      redFlags: [{ id: 'fee', label: hostile, match: hostile, forcesScam: true }],
    });
  }, HOSTILE);
  await expect(page.locator('#result li').first()).toContainText(HOSTILE);
  await expect(page.locator('#result')).toContainText(HOSTILE);
  await expect(page.locator('img')).toHaveCount(0);
});

test('red flags without a model score show no percentage', async ({ openPopup }) => {
  const page = await openPopup();
  await page.evaluate(async () => {
    const { renderResult } = await import('./ui/result.js');
    renderResult(document.getElementById('result'), {
      verdict: 'Likely scam', decidedBy: 'red_flags', fraudProbability: 0, confidence: 0,
      raised: [], lowered: [], redFlags: [{ id: 'fee', label: 'Asks you to pay money', match: 'x', forcesScam: true }],
    });
  });
  await expect(page.locator('#result')).toContainText('Decided by red flags');
  await expect(page.locator('#result')).toContainText(NOT_ENOUGH);
  await expect(page.locator('#result')).not.toContainText('%');
});

test('right-click check stores the result and the popup shows it', async ({ openPopup, worker }) => {
  // the menu item exists
  await expect.poll(() => worker.evaluate(
    () => chrome.contextMenus.update('scamshield-check', {}).then(() => true, () => false),
  )).toBe(true);

  // opening the popup is not always allowed; then the badge says there is a result
  await worker.evaluate(async () => {
    chrome.action.openPopup = () => Promise.reject(new Error('not allowed'));
    await globalThis.handleMenuClick({ menuItemId: 'scamshield-check', selectionText: 'pay a registration fee' });
  });
  const stored = await lastResult(worker);
  expect(stored.text).toBe('pay a registration fee');
  expect(stored.result.verdict).toBe('Likely scam');
  expect(await worker.evaluate(() => chrome.action.getBadgeText({}))).toBe('!');
  expect(await worker.evaluate(() => chrome.action.getBadgeBackgroundColor({}))).toEqual([42, 70, 255, 255]);

  const page = await openPopup();
  await expect(box(page)).toHaveValue('pay a registration fee');
  await expect(verdict(page)).toHaveText('Likely scam');
  await expect.poll(() => worker.evaluate(() => chrome.action.getBadgeText({}))).toBe('');
});

test('a failed right-click check is reported, and the next one works', async ({ openPopup, worker }) => {
  // an older result must not be left looking like the answer to the new selection
  await worker.evaluate(async () => {
    await chrome.storage.local.set({ lastResult: { text: 'old', result: {} } });
    chrome.action.openPopup = () => Promise.reject(new Error('not allowed'));
    const realFetch = globalThis.fetch;
    globalThis.fetch = () => { globalThis.fetch = realFetch; return Promise.reject(new Error('broken')); };
    await globalThis.handleMenuClick({ menuItemId: 'scamshield-check', selectionText: 'pay a registration fee' });
  });
  expect(await lastResult(worker)).toEqual({ text: 'pay a registration fee', failed: true });

  const page = await openPopup();
  await expect(box(page)).toHaveValue('pay a registration fee');
  await expect(page.locator('#result')).toContainText('The check failed');
  await expect(verdict(page)).toHaveCount(0);

  // the failed model load is not cached
  await worker.evaluate(() => globalThis.handleMenuClick(
    { menuItemId: 'scamshield-check', selectionText: 'pay a registration fee' }));
  expect((await lastResult(worker)).result.verdict).toBe('Likely scam');
});
