// install.sh, from this clone's last commit, into a home folder of its own. Needs npm: CASA_TEST_INSTALL=1 npm test
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skip = process.env.CASA_TEST_INSTALL ? false : 'set CASA_TEST_INSTALL=1 to run it';
const root = fileURLToPath(new URL('..', import.meta.url));
const script = readFileSync(join(root, 'install.sh'), 'utf8');
const home = mkdtempSync(join(tmpdir(), 'casa install ')); // with a space, as some home folders have
const command = join(home, '.local/bin/casa-alameda');
const cache = skip ? '' : execFileSync('npm', ['config', 'get', 'cache'], { encoding: 'utf8' }).trim();
const install = (env = {}, text = script) => spawnSync('bash', { input: text, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, npm_config_cache: cache, INSTALL_SRC: root, ...env } });
const works = () => assert.match(execFileSync(command, ['--version'], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: home } }), /^casa-alameda \d+\.\d+/);
const inHome = () => readdirSync(join(home, '.casa-alameda')).sort();
after(() => rmSync(home, { recursive: true, force: true }));

test('a download that is cut off does nothing', () => {
  for (const part of [0.3, 0.6, 0.95]) { install({}, script.slice(0, script.length * part)); assert.equal(existsSync(join(home, '.casa-alameda')), false); }
});
test('it installs, updates in place, and a failed update leaves the old version', { skip }, () => {
  const first = install();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /Installed: casa-alameda/);
  works();
  writeFileSync(join(home, '.casa-alameda/config.json'), '{}');
  assert.match(install().stdout, /Updated: casa-alameda .* -> casa-alameda/);
  works();
  const bin = join(home, 'broken'); // an npm that fails half way
  mkdirSync(bin);
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\nmkdir node_modules\nexit 1\n');
  chmodSync(join(bin, 'npm'), 0o755);
  const failed = install({ PATH: `${bin}:${process.env.PATH}` });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /The version you had still works/);
  works();
  assert.deepEqual(inHome(), ['app', 'config.json']);
});
test('it removes the tool and nothing else, and leaves the command of others alone', { skip }, () => {
  assert.equal(install({ INSTALL_UNINSTALL: '1' }).status, 0);
  assert.equal(existsSync(command), false);
  assert.deepEqual(inHome(), ['config.json']);
  writeFileSync(command, 'not ours');
  assert.match(install().stderr, /not ours/);
  assert.equal(readFileSync(command, 'utf8'), 'not ours');
});
test('the package has what it needs and nothing else, and works when npm installs it', { skip }, () => {
  const env = { ...process.env, HOME: home, npm_config_cache: cache }; // a proxy stays
  const [pack] = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', home], { cwd: root, encoding: 'utf8', env }));
  for (const { path } of pack.files) assert.match(path, /^(package\.json|README\.md|LICENSE|casa-alameda\.mjs|lib\/.*\.mjs|cli\/.*\.mjs)$/);
  const there = join(home, 'elsewhere');
  mkdirSync(there);
  writeFileSync(join(there, 'package.json'), '{"type":"module"}');
  execFileSync('npm', ['install', '--no-audit', '--no-fund', join(home, pack.filename)], { cwd: there, env, stdio: 'pipe' });
  assert.match(execFileSync('npx', ['casa-alameda', '--version'], { cwd: there, encoding: 'utf8', env }), /^casa-alameda \d/);
  assert.match(execFileSync(process.execPath, ['-e', "import('casa-alameda').then((c) => console.log(Object.keys(c).join()))"], { cwd: there, encoding: 'utf8' }), /load.*refresh/);
});
