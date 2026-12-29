#!/usr/bin/env node
// Pictures of the real tool, next to this file: it runs in tmux, and a browser window draws what is on the screen.
// Needs tmux, Playwright and a PostgreSQL server with the databases casa_alameda (current) and casa_demo (some days old):
//   PGHOST=… PGPORT=… PGUSER=… xvfb-run -a node docs/cli/screenshots.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const home = mkdtempSync(join(tmpdir(), 'casa-pictures-'));
const { PGHOST: host = 'localhost', PGPORT: port = 5432, PGUSER: user = 'postgres' } = process.env;
mkdirSync(join(home, '.casa-alameda'));
writeFileSync(join(home, '.casa-alameda/config.json'), JSON.stringify({ servers: [{ name: 'demo-server', host, port: Number(port), user }], current: 'demo-server' }));
const tmux = (...args) => execFileSync('tmux', ['-L', 'casa-pictures', ...args], { encoding: 'utf8' });
const entry = fileURLToPath(new URL('../../casa-alameda.mjs', import.meta.url));
// name of the picture: the keys, and what the screen shows when it is ready
const MENU = /connected[^]*My databases/;
const SCREENS = {
  menu: [[], MENU],
  'add-server': [['Servers', 'Add a server', 'db.example.com'], /❯ Address +db/],
  'deploy-name': [['1', '_test'], /This name is free/],
  'deploy-name-taken': [['1'], /already holds/],
  'deploy-review': [['1', '_test', 'Enter', 'Enter', '1'], /Review/],
  'deploy-working': [['1', '_test', 'Enter', 'Enter', '1', '1'], /2023 to 2025/],
  databases: [['2'], /casa_demo.*small/],
  doctor: [['Doctor'], /Check again/],
  backup: [['Back up'], /Back up casa_demo/],
  remove: [['2', '2', 'Remove'], /Last backup/],
};
/** Braille dots come from another font, so each gets the width of a cell. */
const text = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u2800-\u28ff]/g, '<i>$&</i>');
/** The colors of a terminal as HTML. */
function html(ansi) {
  let style = {};
  return ansi.split(/(\u001b\[[\d;]*m)/).map((part) => {
    const codes = part.match(/^\u001b\[([\d;]*)m$/);
    if (!codes) return part && `<span style="color:${style.inverse ? '#062a30' : style.color ?? '#fff1d6'};background:${style.inverse ? '#fff1d6' : style.background ?? 'none'};font-weight:${style.bold ? 700 : 400}">${text(part)}</span>`;
    const n = codes[1].split(';').map(Number);
    for (let i = 0; i < n.length; i += 1) {
      if (n[i] === 0) style = {};
      else if (n[i] === 1) style.bold = true; else if (n[i] === 22) style.bold = false;
      else if (n[i] === 7) style.inverse = true; else if (n[i] === 27) style.inverse = false;
      else if (n[i] === 39) delete style.color; else if (n[i] === 49) delete style.background;
      else if (n[i] === 38 || n[i] === 48) { style[n[i] === 38 ? 'color' : 'background'] = `rgb(${n.slice(i + 2, i + 5)})`; i += 4; }
    }
    return '';
  }).join('');
}
const screen = (name) => tmux('capture-pane', '-t', name, '-p');
async function until(name, pattern) { for (let i = 0; i < 900; i += 1) { if (pattern.test(screen(name))) return; await sleep(100); } throw new Error(`${name}: ${pattern} did not come\n${screen(name)}`); }
const browser = await chromium.launch({ headless: false });
try {
  tmux('new-session', '-d', '-s', 'main', '-x', '96', '-y', '48', 'sleep 600');
  tmux('set-option', '-g', 'default-terminal', 'tmux-256color');
  for (const [name, [keys, ready]] of Object.entries(SCREENS)) {
    tmux('new-session', '-d', '-s', name, '-x', '96', '-y', '48', `env -u PGHOST -u PGPORT -u PGUSER COLORTERM=truecolor HOME='${home}' node '${entry}'`);
    await until(name, MENU);
    for (const key of keys) {
      // A name such as Doctor is the number of that entry
      const number = /^[A-Z]/.test(key) && key !== 'Enter' ? screen(name).match(new RegExp(`(\\d)\\. ${key}`))[1] : key;
      tmux('send-keys', '-t', name, number);
      await sleep(900);
    }
    await until(name, ready);
    const lines = tmux('capture-pane', '-t', name, '-p', '-e').trimEnd();
    const page = await browser.newPage({ viewport: { width: 1100, height: 1000 }, deviceScaleFactor: 2 });
    await page.setContent(`<style>i{display:inline-block;width:1ch;height:1em;line-height:1;font-style:normal;overflow:visible}</style><pre style="display:inline-block;margin:0;padding:18px 22px;border-radius:12px;background:#062a30;font:15px/1.25 'DejaVu Sans Mono',monospace">${html(lines)}</pre>`);
    await page.locator('pre').screenshot({ path: fileURLToPath(new URL(`${name}.png`, import.meta.url)), omitBackground: true });
    await page.close();
    if (name === 'deploy-working') { tmux('send-keys', '-t', name, 'C-c'); await until(name, /Nothing was changed/); }
    tmux('kill-session', '-t', name);
  }
} finally {
  tmux('kill-server');
  await browser.close();
  rmSync(home, { recursive: true, force: true });
}
