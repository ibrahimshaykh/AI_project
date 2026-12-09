// The LinkedIn content script, on local fixtures served as if they were linkedin.com/jobs pages.
// Nothing reaches the real LinkedIn: every web request is answered here or refused.
// Run from extension/: npx playwright test
import { test as base, expect, chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const EXTENSION = fileURLToPath(new URL('..', import.meta.url));
const SHOTS = fileURLToPath(new URL('../../.playwright-mcp/', import.meta.url));
const fixture = (name) => readFileSync(new URL(`fixtures/linkedin-${name}.html`, import.meta.url), 'utf8');

const test = base.extend({
  // open(fixtureName, path) loads a fixture; afterwards nothing may have gone wrong.
  open: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
    const problems = [];
    let body = '';
    let address = '';
    await context.route(/^https?:/, (route) => {
      const url = route.request().url();
      if (url === address) return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
      if (!url.endsWith('/favicon.ico')) problems.push(`request ${url}`);
      return route.fulfill({ status: 204 });
    });
    await use(async (name, path = '/jobs/view/1/') => {
      body = fixture(name);
      address = `https://www.linkedin.com${path}`;
      const page = await context.newPage();
      page.on('dialog', (dialog) => { problems.push(`dialog ${dialog.message()}`); dialog.dismiss(); });
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(message.text());
      });
      await page.goto(address);
      return page;
    });
    await context.close();
    expect(problems).toEqual([]);
  },
});

// Playwright locators look inside the badge's open shadow root.
const badge = (page) => page.locator('scamshield-badge .ss-badge');
const panel = (page) => page.getByRole('dialog', { name: 'ScamShield result' });
const settle = (page) => page.waitForTimeout(700); // longer than the 250 ms debounce

test('manifest runs only on LinkedIn and asks for nothing new', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  expect(manifest.permissions).toEqual(['contextMenus', 'storage']);
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.content_scripts).toEqual([
    { matches: ['https://www.linkedin.com/*'], js: ['content/linkedin.js'] },
  ]);
  expect(manifest.web_accessible_resources).toEqual([{
    resources: ['core/*', 'ui/*', 'content/selectors.js', 'content/badge.css'],
    matches: ['https://www.linkedin.com/*'],
  }]);
});

test('a scam posting gets a badge after the title and a panel with red flags', async ({ open }) => {
  const page = await open('view-scam');
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
  await expect(page.locator('.job-details-jobs-unified-top-card__job-title + scamshield-badge')).toHaveCount(1);
  await expect(panel(page)).toBeHidden();
  await expect(badge(page)).toHaveCSS('background-color', 'rgb(255, 74, 43)');
  await page.screenshot({ path: `${SHOTS}linkedin-scam-badge.png` });

  await badge(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(badge(page)).toHaveAttribute('aria-expanded', 'true');
  // the fee is a line of its own: this needs the line breaks of the list
  await expect(panel(page).locator('.ss-flags strong')).toContainText(['Asks you to pay money']);
  await expect(panel(page).locator('.ss-flags q').first()).toHaveText('Registration fee: Rs. 2000');
  await page.screenshot({ path: `${SHOTS}linkedin-scam-panel.png` });
});

test('a genuine posting gets Looks real', async ({ open }) => {
  const page = await open('view-real');
  await expect(badge(page)).toHaveText('ScamShield: Looks real');
  await expect(badge(page)).toHaveCSS('background-color', 'rgb(216, 255, 62)');
  await page.screenshot({ path: `${SHOTS}linkedin-real-badge.png` });
  await badge(page).click();
  await expect(panel(page)).toContainText("Model's fraud estimate");
  await page.screenshot({ path: `${SHOTS}linkedin-real-panel.png` });
});

test('the panel works from the keyboard and closes with Escape or its button', async ({ open }) => {
  const page = await open('view-scam');
  const close = panel(page).getByRole('button', { name: 'Close' });

  await badge(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(badge(page)).toBeFocused();
  await expect(badge(page)).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('Space');
  await expect(panel(page)).toBeVisible();
  await close.click();
  await expect(panel(page)).toBeHidden();
  await expect(badge(page)).toBeFocused();

  // Escape also works when the focus has moved back to the page
  await badge(page).click();
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();

  await badge(page).click();
  await badge(page).click();
  await expect(panel(page)).toBeHidden();
});

test('swapping jobs quickly ends on the last one', async ({ open }) => {
  const page = await open('search', '/jobs/search/?currentJobId=1');
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
  await page.evaluate(async () => {
    for (const id of ['real', 'scam', 'real']) {
      window.openJob(id);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  await expect(badge(page)).toHaveText('ScamShield: Looks real');
  await settle(page);
  await expect(badge(page)).toHaveText('ScamShield: Looks real');
  await expect(page.locator('scamshield-badge')).toHaveCount(1);
});

test('unrelated page changes leave an open panel alone; a removed badge comes back', async ({ open }) => {
  const page = await open('view-scam');
  await badge(page).click();
  await page.evaluate(() => document.body.append(document.createElement('aside')));
  await settle(page);
  await expect(panel(page)).toBeVisible();

  await page.evaluate(() => document.querySelector('scamshield-badge').remove());
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
  await expect(badge(page)).toHaveAttribute('aria-expanded', 'false');
  await badge(page).click();
  await expect(panel(page)).toBeVisible();
});

test('a page that never stops changing still gets a badge', async ({ open }) => {
  const page = await open('search', '/jobs/collections/');
  await page.evaluate(() => {
    document.querySelector('#detail').replaceChildren();
    setInterval(() => { document.querySelector('h2').textContent = `Jobs ${Date.now()}`; }, 50);
  });
  await settle(page);
  await expect(badge(page)).toHaveCount(0);
  await page.evaluate(() => window.openJob('real'));
  await expect(badge(page)).toHaveText('ScamShield: Looks real', { timeout: 3000 });
});

test('the badge goes away when the job does', async ({ open }) => {
  const page = await open('search', '/jobs/search/');
  await expect(badge(page)).toHaveCount(1);
  await page.evaluate(() => document.querySelector('#detail').replaceChildren());
  await expect(page.locator('scamshield-badge')).toHaveCount(0);

  await page.evaluate(() => window.openJob('scam'));
  await expect(badge(page)).toHaveCount(1);
  // in-site navigation away from /jobs/
  await page.evaluate(() => {
    history.pushState({}, '', '/feed/');
    document.body.append(document.createElement('aside'));
  });
  await expect(page.locator('scamshield-badge')).toHaveCount(0);
});

test('an unknown layout gets no badge and no errors', async ({ open }) => {
  const page = await open('unknown');
  await settle(page);
  await expect(page.locator('scamshield-badge')).toHaveCount(0);
});

test('markup written in a posting is shown as text and never runs', async ({ open }) => {
  const page = await open('view-real');
  await page.evaluate(() => {
    document.querySelector('.description__text').textContent =
      'Contact me <script>pwned()</script> on WhatsApp for this role in our team.';
    window.pwned = () => { window.ran = true; };
  });
  await expect(badge(page)).toBeVisible();
  await settle(page);
  await badge(page).click();
  await expect(panel(page).locator('.ss-flags q')).toContainText('<script>pwned()</script>');
  await expect(panel(page).locator('script, img')).toHaveCount(0);
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
});

test("page styles do not reach the badge, and the badge's do not reach the page", async ({ open }) => {
  const page = await open('view-scam');
  await expect(badge(page)).toBeVisible();
  await page.addStyleTag({
    content: `* { text-transform: uppercase; letter-spacing: 9px; }
      button, scamshield-badge, main > scamshield-badge { display: none !important; visibility: hidden !important; }`,
  });
  await expect(badge(page)).toBeVisible();
  await expect(badge(page)).toHaveCSS('text-transform', 'none');
  await expect(badge(page)).toHaveCSS('letter-spacing', 'normal');
  await page.evaluate(() => {
    const own = document.createElement('div');
    own.className = 'ss-badge ss-result';
    own.textContent = 'page element';
    document.body.append(own);
  });
  await expect(page.locator('body > .ss-badge')).toHaveCSS('border-top-width', '0px');
});

test('a click on the badge does not reach the page around it', async ({ open }) => {
  const page = await open('view-scam');
  await expect(badge(page)).toBeVisible();
  await page.evaluate(() => document.querySelector('main').addEventListener('click', () => { window.clicked = true; }));
  await badge(page).click();
  await expect(panel(page)).toBeVisible();
  expect(await page.evaluate(() => window.clicked)).toBeUndefined();
});

test('a 20,000 character description is checked', async ({ open }) => {
  const page = await open('view-real');
  await page.evaluate(() => {
    document.querySelector('.description__text').textContent =
      'We build analytics tools for hospitals with a friendly team.\n'.repeat(340)
      + 'Pay a registration fee of $20 to start.';
  });
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
});

// The two-pane view can update the title and company before the description.
const retitle = (page, title, jobId) => page.evaluate(([title, jobId]) => {
  if (jobId) history.replaceState({}, '', `/jobs/search/?currentJobId=${jobId}`);
  if (title) document.querySelector('#detail h1').textContent = title;
}, [title, jobId]);
const redescribe = (page, text) => page.evaluate((text) => {
  document.querySelector('.jobs-description__content').textContent = text;
}, text);
const hostDisplay = (page) => page.evaluate(() => {
  const host = document.querySelector('scamshield-badge');
  return host ? getComputedStyle(host).display : 'none';
});

test('a new title is never judged with the previous description', async ({ open }) => {
  const page = await open('search', '/jobs/search/?currentJobId=1');
  await page.evaluate(() => window.openJob('real'));
  await expect(badge(page)).toHaveText('ScamShield: Looks real');

  await retitle(page, 'Data Entry Clerk - Work From Home', 2);
  for (let waited = 0; waited < 800; waited += 200) {
    await page.waitForTimeout(200);
    expect(await hostDisplay(page)).toBe('none');
  }
  await expect(page.locator('scamshield-badge')).toHaveCount(0);

  await redescribe(page, 'Pay a registration fee to start immediately. Earn money from home.');
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
});

test('the badge hides at once when the title or job changes', async ({ open }) => {
  const page = await open('search', '/jobs/search/?currentJobId=1');
  await expect(badge(page)).toBeVisible();
  const afterChange = (change) => page.evaluate(async (change) => {
    if (change === 'title') document.querySelector('#detail h1').textContent = 'Another job';
    else {
      history.replaceState({}, '', '/jobs/search/?currentJobId=2');
      document.body.append(document.createElement('aside'));
    }
    await new Promise((resolve) => setTimeout(resolve, 30)); // well inside the 250 ms debounce
    return getComputedStyle(document.querySelector('scamshield-badge')).display;
  }, change);
  expect(await afterChange('title')).toBe('none');
  await redescribe(page, 'We build analytics tools for hospitals with a friendly team of engineers.');
  await expect(badge(page)).toBeVisible();
  expect(await afterChange('job id')).toBe('none');
});

test('the same description under another job id stays blank', async ({ open }) => {
  const page = await open('search', '/jobs/search/');
  await expect(badge(page)).toBeVisible();
  // LinkedIn adding the id of the job already open is not a change of job
  await retitle(page, null, 1);
  await page.evaluate(() => document.body.append(document.createElement('aside')));
  await settle(page);
  await expect(badge(page)).toBeVisible();

  await retitle(page, null, 2);
  await page.evaluate(() => document.body.append(document.createElement('aside')));
  await settle(page);
  await expect(page.locator('scamshield-badge')).toHaveCount(0);

  // back on the job that was checked
  await retitle(page, null, 1);
  await page.evaluate(() => document.body.append(document.createElement('aside')));
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
});

test('a new posting without an id does not inherit the previous job id', async ({ open }) => {
  const page = await open('search', '/jobs/search/?currentJobId=1');
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
  // another posting is shown before the address names it
  await page.evaluate(() => {
    history.replaceState({}, '', '/jobs/search/');
    window.openJob('real');
  });
  await expect(badge(page)).toHaveText('ScamShield: Looks real');
  await settle(page);

  await retitle(page, null, 2);
  await page.evaluate(() => document.body.append(document.createElement('aside')));
  await settle(page);
  await expect(badge(page)).toHaveText('ScamShield: Looks real');
});

test('a bare h1 counts as the title only on a /jobs/view/ page', async ({ open }) => {
  const bare = () => {
    const heading = document.createElement('h1');
    heading.textContent = 'Jobs for you';
    const description = document.createElement('div');
    description.className = 'description__text';
    description.textContent = 'Pay a registration fee to start immediately.';
    document.body.replaceChildren(heading, description);
  };
  const search = await open('unknown', '/jobs/search/');
  await search.evaluate(bare);
  await settle(search);
  await expect(search.locator('scamshield-badge')).toHaveCount(0);

  const view = await open('unknown', '/jobs/view/1/');
  await view.evaluate(bare);
  await expect(badge(view)).toHaveText('ScamShield: Likely scam');
});

// Without the extension: the script runs in a plain page with a chrome.runtime that always fails.
base('loading the model is given up after 3 failures', async ({ page }) => {
  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: fixture('view-real') }));
  await page.goto('https://www.linkedin.com/jobs/view/1/');
  await page.evaluate(() => {
    window.attempts = 0;
    window.chrome = { runtime: { getURL: () => { window.attempts += 1; throw new Error('gone'); } } };
  });
  await page.addScriptTag({ path: `${EXTENSION}content/linkedin.js` });
  for (let i = 0; i < 5; i += 1) {
    await page.evaluate(() => document.body.append(document.createElement('aside')));
    await page.waitForTimeout(400);
  }
  expect(await page.evaluate(() => window.attempts)).toBe(3);
  await expect(page.locator('scamshield-badge')).toHaveCount(0);
});

test('the newer LinkedIn layout (random class names, no h1) still gets a badge after the title link', async ({ open }) => {
  const page = await open('view-hashed', '/jobs/search-results/?currentJobId=1');
  await expect(badge(page)).toHaveText('ScamShield: Likely scam');
  await expect(page.locator('a:has-text("Data Entry Clerk") + scamshield-badge')).toHaveCount(1);
  await badge(page).click();
  await expect(panel(page).locator('.ss-flags q').first()).toHaveText('Registration fee: Rs. 2000');
});
