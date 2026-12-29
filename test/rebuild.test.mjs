// Rebuild, remove and update. Most need a PostgreSQL: CASA_TEST_DATABASE=1 npm test
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const home = realpathSync(mkdtempSync(join(tmpdir(), 'casa-rebuild-'))); // macOS has two names for it
Object.assign(process.env, { CASA_HOME: join(home, 'casa'), CASA_BACKUPS: join(home, 'backups') });
const casa = await import('../lib/api.mjs');
const { ask, envOf, send } = await import('../lib/psql.mjs');
const { rebuild, remove } = await import('../lib/rebuild.mjs');
const { deploy } = await import('../lib/server.mjs');
const { isNewer } = await import('../cli/update.mjs');
const { VARIABLES } = await import('../cli/session.mjs');
const { App } = await import('../cli/ui/app.mjs');
const { h } = await import('../cli/ui/theme.mjs');
const { KEY, terminal } = await import('./terminal.mjs');

const skip = process.env.CASA_TEST_DATABASE ? false : 'set CASA_TEST_DATABASE=1 to run it';
const start = { database: 'postgres' };
const id = `casa_test_r${process.pid}`;
const name = `${id}_a`;
const asOf = casa.asOfMoment('2023-07-01');
const databases = async () => (await ask(start, `SELECT datname FROM pg_database WHERE datname LIKE '${id}%' ORDER BY 1`)).flat();
const age = () => send({ database: name }, ['UPDATE sample_meta.data_info SET kit_version = 0;\nCREATE TABLE sales.mine (x int);\n']);
/** Someone who stays connected. */
async function visit() {
  spawn('psql', ['-X', '-c', 'SELECT pg_sleep(60)'], { env: { ...envOf({ database: name }), PGAPPNAME: 'a report' }, stdio: 'ignore' }).unref();
  while (!(await ask(start, "SELECT 1 FROM pg_stat_activity WHERE application_name = 'a report'")).length) await sleep(50);
}
let made;
before(async () => { if (!skip) { made = await deploy(start, { database: name, asOf }); await age(); await send(start, [`CREATE DATABASE ${id}_other;\n`]); } });
after(async () => {
  if (!skip) {
    for (const d of await databases()) await ask(start, `DROP DATABASE ${d} WITH (FORCE)`);
    for (const [r] of await ask(start, `SELECT rolname FROM pg_roles WHERE rolname LIKE '${id}%'`)) await ask(start, `DROP ROLE ${r}`);
  }
  rmSync(home, { recursive: true, force: true });
});

test('versions', () => { assert.ok(isNewer('1.10.0', '1.9.9')); assert.ok(!isNewer('1.1.0', '1.1.0')); assert.ok(!isNewer('1.0.9', '1.1.0')); });
test('a rebuild that is stopped, or while someone is connected, leaves the old one in use', { skip }, async () => {
  const was = await databases();
  await assert.rejects(casa.refresh({ database: name }), { code: 'OTHER_VERSION', message: /casa-alameda rebuild/ });
  const stopper = new AbortController();
  await assert.rejects(rebuild(start, { database: name, asOf, signal: stopper.signal, onStep: (p) => { if (p.step === 'check') stopper.abort(); } }), { code: 'ABORTED' });
  assert.deepEqual(await databases(), was);
  await visit();
  await assert.rejects(rebuild(start, { database: name, asOf, waitSeconds: 1 }), { code: 'IN_USE', message: /a report/ });
  await ask(start, "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'a report'");
  assert.deepEqual(await databases(), was);
  assert.equal((await casa.read({ database: name })).kitVersion, 0);
});
test('a rebuild gives the same name, login and password, also from inside, and keeps the old one', { skip }, async () => {
  const t = terminal(h(App, { version: '1', start: [['home'], ['rebuildRun', { server: VARIABLES, databases: [name], asOf }]] }));
  assert.match(await t.see(/Done\. /, 60), new RegExp(`Kept: ${name}_old`));
  t.close();
  assert.equal((await casa.read({ database: name })).current, true);
  const reader = { database: name, user: made.reader, password: made.password };
  assert.ok(Number((await ask(reader, 'SELECT count(*) FROM operations.shops'))[0][0]) > 0);
  await assert.rejects(ask(reader, 'SELECT * FROM sample_meta.data_info'), { code: 'PERMISSION' });
  assert.deepEqual(await ask({ database: `${name}_old` }, "SELECT to_regclass('sales.mine') IS NOT NULL"), [['t']]);
  await age();
  await visit();
  assert.equal((await rebuild({ database: name }, { database: name, asOf, disconnect: true })).kept, `${name}_old2`);
});
test('remove takes only ours, only with the name, and the login with the last database', { skip }, async () => {
  const was = await databases();
  await assert.rejects(remove(start, { database: `${id}_other`, confirm: `${id}_other` }), { code: 'NOT_CASA' });
  await assert.rejects(remove(start, { database: name, confirm: 'yes' }), { code: 'CONFIRM' });
  assert.deepEqual(await databases(), was);
  assert.equal((await remove({ database: name }, { database: name, confirm: name })).loginRemoved, false);
  assert.equal((await remove(start, { database: `${name}_old2`, confirm: `${name}_old2` })).loginRemoved, false);
  const info = await casa.read({ database: `${name}_old` });
  const t = terminal(h(App, { version: '1', start: [['home'], ['remove', { server: VARIABLES, database: { name: `${name}_old`, info } }]] }));
  await t.see(/Type its name/);
  await t.press(...name, KEY.enter, KEY.down, KEY.enter);
  await t.see(/✗ Type .*_old first/);
  await t.press(KEY.up, KEY.up, ...'_old', KEY.enter, KEY.down, KEY.enter);
  await t.see(/Removed\. +The database is gone, and its login too/);
  t.close();
  assert.deepEqual(await databases(), [`${id}_other`]);
  assert.deepEqual(await ask(start, `SELECT 1 FROM pg_roles WHERE rolname = '${made.reader}'`), []);
});
test('update installs the version on GitHub, and says when the history changes', () => {
  // An installed copy, and a curl that answers like GitHub
  const root = fileURLToPath(new URL('..', import.meta.url));
  const app = join(home, 'casa/app');
  mkdirSync(app, { recursive: true });
  for (const f of ['casa-alameda.mjs', 'package.json', 'lib', 'cli', 'node_modules']) cpSync(join(root, f), join(app, f), { recursive: true });
  writeFileSync(join(app, '.installed'), `main\n${join(home, 'my bin')}\n`);
  const bin = join(home, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'curl'), `#!/bin/sh
case "$*" in
  */main/package.json) echo '{"version":"99.0.0"}' ;;
  */main/lib/simulate.mjs) echo 'export const KIT_VERSION = 2;' ;;
  */main/install.sh) echo 'echo "$INSTALL_REF|$INSTALL_BIN_DIR|$CASA_HOME" > "$CASA_HOME/ran"' ;;
  *) exit 22 ;;
esac
`);
  chmodSync(join(bin, 'curl'), 0o755);
  const update = (path) => spawnSync(process.execPath, [join(app, 'casa-alameda.mjs'), 'update'], { encoding: 'utf8', env: { ...process.env, PATH: path } });
  const done = update(bin + delimiter + process.env.PATH);
  assert.match(done.stdout, /Updated: .* -> 99\.0\.0\n.*rebuild --all/);
  assert.equal(readFileSync(join(home, 'casa/ran'), 'utf8'), `main|${join(home, 'my bin')}|${join(home, 'casa')}\n`);
  writeFileSync(join(bin, 'curl'), '#!/bin/sh\necho "curl: (6) Could not resolve host" >&2\nexit 6\n');
  const offline = update(bin + delimiter + process.env.PATH);
  assert.equal(offline.status, 1);
  assert.match(offline.stderr, /GitHub did not answer/);
});
