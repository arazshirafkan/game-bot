// Automated WCAG 2.2 AA smoke audit for the standalone site at mobile and desktop sizes.
// Uses axe-core in Chromium; failing screens and a compact violation report are retained as CI evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { ORIGIN, startOwnServer } from './own-server.mjs';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await startOwnServer({ tls: true });
assert.ok(server.first.ok, server.output());
server.google.people.set('A11y', { sub: '301', email: 'a11y@example.test', email_verified: true, given_name: 'A11y' });
const user = { id: 700000301, first_name: 'A11y', language_code: 'en' };
for (const channel of server.mock.state.channels.values()) channel.members.add(user.id);

const browser = await chromium.launch({
  proxy: { server: 'http://127.0.0.1:9', bypass: '*.test,127.0.0.1' },
  args: [`--host-resolver-rules=MAP games.test:443 127.0.0.1:${server.frontPort}, MAP accounts.test:443 127.0.0.1:${server.frontPort}`],
});
const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();
page.setDefaultTimeout(10000);
await page.route(`${ORIGIN}/__axe/axe.min.js`, (route) => route.fulfill({
  status: 200,
  contentType: 'text/javascript; charset=utf-8',
  body: fs.readFileSync(axePath, 'utf8'),
}));
const failures = [];
await page.route(ORIGIN + '/__test/axe.min.js', (route) => route.fulfill({
  status: 200,
  contentType: 'application/javascript',
  body: fs.readFileSync(axePath),
}));

async function audit(label) {
  /* Navigation replaces the document and clears injected scripts; check the current page each time. */
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ url: `${ORIGIN}/__axe/axe.min.js` });
  const result = await page.evaluate(async () => window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  const relevant = result.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    description: v.help,
    nodes: v.nodes.slice(0, 5).map((n) => ({
      target: n.target,
      summary: n.failureSummary?.slice(0, 500),
    })),
    total_nodes: v.nodes.length,
  }));
  console.log(JSON.stringify({ audit: label, violations: relevant }, null, 2));
  if (relevant.length) {
    failures.push({ label, violations: relevant });
    const output = path.join(ROOT, 'test', 'output', 'reports');
    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({ path: path.join(output, 'a11y-' + label + '.png'), fullPage: true });
  }
}

try {
  await page.goto(ORIGIN + '/');
  await page.locator('.login').waitFor();
  await audit('login-en-mobile');
  await page.getByRole('button', { name: 'فارسی' }).click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  await audit('login-fa-mobile');

  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.btn.google').click();
  await page.waitForURL('https://accounts.test/**');
  await page.getByRole('link', { name: 'A11y' }).click();
  await page.waitForURL(`${ORIGIN}/**`);
  await page.locator('.covers .cover').first().waitFor();
  await audit('home-en-mobile');

  for (const [index, label] of [[1, 'ranks'], [2, 'profile'], [3, 'settings']]) {
    await page.locator('.tabbar button').nth(index).click();
    await page.waitForTimeout(250);
    await audit(`${label}-en-mobile`);
  }

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator('.tabbar button').nth(0).click();
  await audit('home-en-desktop');

  await page.locator('.tabbar button').nth(3).click();
  const language = page.getByRole('button', { name: /فارسی|Persian/ }).first();
  if (await language.count()) {
    await language.click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    await page.locator('.tabbar button').nth(0).click();
    await audit('home-fa-desktop');
  }

  assert.equal(failures.length, 0, `WCAG 2.2 AA violations found: ${failures.map((f) => f.label + ':' + f.violations.map((v) => v.id).join(',')).join('; ')}`);
} finally {
  await browser.close();
  const code = await server.close();
  if (code !== 0) failures.push({ label: 'server-shutdown', violations: [] });
}
