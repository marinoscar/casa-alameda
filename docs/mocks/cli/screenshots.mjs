#!/usr/bin/env node
// Pictures of the screens of the mock, next to this file. Needs Playwright and a real browser window:
//   xvfb-run -a node docs/mocks/cli/screenshots.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = new URL('./', import.meta.url);
// name of the picture: the screen, the text to type, and whether to wait for the work to end
const SCREENS = {
  menu: ['home'], doctor: ['doctor'], 'deploy-name': ['name', '#nm', 'casa_alameda_test'], 'deploy-name-taken': ['name', '#nm', 'orders'], 'deploy-review': ['review'], 'deploy-working': ['run', null, null, 1400],
  databases: ['dbs'], refresh: ['refresh', null, null, 4200], schedule: ['sched'], backup: ['backup'], update: ['update'], remove: ['remove', '#rm', 'casa_demo'],
};
const browser = await chromium.launch({ headless: false });
await Promise.all(Object.entries(SCREENS).map(async ([name, [screen, field, text, wait = 200]]) => {
  const page = await browser.newPage({ viewport: { width: 940, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(new URL('index.html', here).href);
  await page.evaluate(() => document.fonts.ready);
  if (screen === 'review') {
    await page.click('#n [data-k=name]');
    for (const i of [0, 0]) await page.click(`#t [data-i="${i}"]`);
  } else await page.click(`#n [data-k=${screen}]`);
  if (field) await page.fill(field, text);
  await page.waitForTimeout(wait);
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('#w').style.boxShadow = 'none'; });
  await page.locator('#w').screenshot({ path: fileURLToPath(new URL(`${name}.png`, here)), omitBackground: true });
}));
await browser.close();
