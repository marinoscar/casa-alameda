// The command line tool and its screens, with a home folder of their own. Some need a PostgreSQL: CASA_TEST_DATABASE=1
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(join(tmpdir(), 'casa-cli-'));
Object.assign(process.env, { CASA_HOME: join(home, 'casa'), PGPASSFILE: join(home, 'pgpass') });
const real = { host: process.env.PGHOST ?? 'localhost', port: process.env.PGPORT ?? '5432', user: process.env.PGUSER ?? 'postgres', password: process.env.PGPASSWORD };
for (const name of ['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE']) delete process.env[name];
const { openTraffic, readConfig, savePassword, savedPassword, saveServer } = await import('../cli/config.mjs');
const { App } = await import('../cli/ui/app.mjs');
const { PETAL, h, wheel } = await import('../cli/ui/theme.mjs');
const casa = await import('../lib/api.mjs');
const { KEY, terminal } = await import('./terminal.mjs');

const skip = process.env.CASA_TEST_DATABASE ? false : 'set CASA_TEST_DATABASE=1 to run it';
const cli = (args, env = {}) => new Promise((done) => { const child = execFile(process.execPath, [fileURLToPath(new URL('../casa-alameda.mjs', import.meta.url)), ...args], { env: { ...process.env, ...env } }, (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })); child.stdin.end(); });
const open = (options, start) => terminal(h(App, { version: '1.1.0', ...(start && { start }) }), options);
beforeEach(() => { rmSync(join(home, 'casa'), { recursive: true, force: true }); rmSync(join(home, 'pgpass'), { force: true }); });
after(() => rmSync(home, { recursive: true, force: true }));

test('the wheel is the one of the brand, and fits its place', () => {
  assert.ok(readFileSync(new URL('../brand/mark-small.svg', import.meta.url), 'utf8').includes(PETAL));
  for (const size of [16, 24]) { const lines = wheel(size); assert.equal(lines.length, size / 2); for (const line of lines) assert.equal(line.reduce((n, s) => n + s.text.length, 0), size); }
});
test('a server is saved without a password, for this person only', () => {
  saveServer({ name: 'demo', host: 'db.example.com', port: '5433', user: 'casa_admin', password: 'never-here' });
  const path = join(home, 'casa', 'config.json');
  assert.doesNotMatch(readFileSync(path, 'utf8'), /never-here|password/);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.deepEqual(readConfig(), { servers: [{ name: 'demo', host: 'db.example.com', port: 5433, user: 'casa_admin' }], current: 'demo' });
  assert.throws(() => saveServer({ name: 'a b', host: 'x', user: 'y' }), { code: 'NAME' });
});
test('the password file keeps the lines of others, and odd letters', () => {
  writeFileSync(join(home, 'pgpass'), '# mine\nother:5432:*:me:keep\n');
  const server = { host: '::1', port: 5432, user: 'casa' };
  savePassword(server, 'a:b\\c');
  savePassword(server, 'd:e\\f');
  assert.equal(savedPassword(server), 'd:e\\f');
  assert.equal(savedPassword({ host: 'other', user: 'me' }), 'keep');
  assert.equal(readFileSync(join(home, 'pgpass'), 'utf8'), '\\:\\:1:5432:*:casa:d\\:e\\\\f\n# mine\nother:5432:*:me:keep\n');
  assert.equal(statSync(join(home, 'pgpass')).mode & 0o777, 0o600);
});
test('without a terminal no screen opens, and wrong use says so', async () => {
  const bare = await cli([]);
  assert.equal(bare.code, 2);
  assert.match(bare.stderr, /A command is missing[^]*Usage/);
  assert.match((await cli(['server', 'use'])).stderr, /server use needs a name/);
  assert.match((await cli(['server', 'use', 'nope'])).stderr, /There is no server nope/);
  assert.match((await cli(['--version'])).stdout, /^casa-alameda \d/);
});
test('the menu fits a wide and a narrow terminal', async () => {
  for (const [columns, rows, border] of [[80, 40, true], [44, 40, false]]) {
    const t = open({ columns, rows });
    const screen = await t.see(/No server yet/);
    assert.equal(screen.includes('╭'), border);
    for (const line of screen.split('\n')) assert.ok([...line].length <= columns, `${columns}: ${line}`);
    t.close();
  }
});
test('keys: typing, moving inside the text, a hidden password, a choice', async () => {
  const t = open({}, [['home'], ['addServer', {}]]);
  await t.press('d', 'q', '1', KEY.left, KEY.back, 'b', KEY.down, KEY.down, KEY.down, 's', 'e', 'c', 'r', 'e', 't', KEY.down, KEY.down, KEY.down, KEY.enter, KEY.right);
  const screen = await t.see(/db1/);
  assert.doesNotMatch(screen, /secret/);
  assert.match(screen, /••••••/);
  assert.match(screen, /Encryption +◂ required ▸/);
  await t.press(KEY.escape);
  await t.see(/Menu/);
  await t.press('q');
  await t.ended;
});
test('the form asks for four things, and for the others only on request', async () => {
  const t = open({}, [['home'], ['addServer', { next: ['deployName'] }]]);
  const short = await t.see(/You name the new database in the next step/);
  for (const name of ['Address', 'Port', 'User', 'Password']) assert.match(short, new RegExp(`${name}  `));
  assert.doesNotMatch(short, /Encryption  |SSH tunnel  |Sign-in database  |Short name  /);
  await t.press(...'db.example.com', KEY.up, KEY.enter);
  const long = await t.see(/❯ Encryption/);
  for (const text of [/Address +db\.example\.com/, /SSH tunnel  /, /Sign-in database +postgres/, /Short name  /]) assert.match(long, text);
  assert.doesNotMatch(long, /More options/);
  await t.press(KEY.left);
  await t.see(/◂ none ▸/);
  await t.see(/! Without encryption, others on the way can read your data/);
  t.close();
});
test('no encryption is a worry only on the way through the internet', () => {
  const none = (host, more) => openTraffic({ host, sslmode: 'disable', ...more });
  for (const host of ['db.example.com', '203.0.113.7', '172.32.0.1', '10.example.com', '2001:db8::1']) assert.match(none(host), /Without encryption/, host);
  for (const host of ['localhost', 'db', '127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.5', '::1', 'fd00::1', '/var/run/postgresql', 'pi.local', '']) assert.equal(none(host), '', host);
  assert.equal(none('db.example.com', { ssh: 'me@example.com' }), '');
  assert.equal(openTraffic({ host: 'db.example.com', sslmode: 'prefer' }), '');
});
test('a sign-in database that does not exist is explained, and the form goes to that field', { skip }, async () => {
  const t = open({}, [['home'], ['addServer', { next: ['deployName'] }]]);
  await t.press(...real.host, KEY.down, KEY.back, KEY.back, KEY.back, KEY.back, ...real.port, KEY.down, ...Array(8).fill(KEY.back), ...real.user, KEY.down, ...(real.password ?? ''), KEY.down, KEY.down, KEY.down, KEY.enter);
  await t.see(/❯ Encryption/);
  await t.press(KEY.down, KEY.down, ...Array(8).fill(KEY.back), ...'casa-new', KEY.down, KEY.down, KEY.enter);
  const screen = await t.see(/✗ The server has no database "casa-new" to sign in to/);
  assert.match(screen, /usually postgres/);
  assert.match(await t.see(/❯ Sign-in database/), /casa-new/);
  await t.press(...Array(8).fill(KEY.back), ...'postgres', KEY.down, KEY.down, KEY.enter);
  await t.see(/Database name/); // on to the deploy
  t.close();
  const said = await cli(['server', 'add', 'wrong', '--host', real.host, '--port', real.port, '--user', real.user, '--start-database', 'casa-new'], real.password ? { PGPASSWORD: real.password } : {});
  assert.match(said.stderr, /no database "casa-new" to sign in to[^]*you name it when you deploy/);
  assert.ok(!readConfig().servers.some((x) => x.name === 'wrong'));
});
test('a server that does not answer is not saved', async () => {
  const t = open({}, [['home'], ['addServer', {}]]);
  await t.press(...'127.0.0.1', KEY.down, KEY.back, KEY.back, KEY.back, KEY.back, '1', KEY.down, KEY.down, KEY.down, KEY.enter);
  await t.see(/✗ .*(refused|not found)/);
  assert.deepEqual(readConfig().servers, []);
  t.close();
});
test('a server is tested, saved and used, on the screen and as a command', { skip }, async () => {
  const t = open({}, [['home'], ['addServer', {}]]);
  await t.press(...real.host, KEY.down, KEY.back, KEY.back, KEY.back, KEY.back, ...real.port, KEY.down, ...Array(8).fill(KEY.back), ...real.user, KEY.down, ...(real.password ?? ''), KEY.up, KEY.up, KEY.up, KEY.up, KEY.enter, KEY.up, KEY.up); // to More options… and back to where it began
  await t.see(/Short name/);
  await t.press(...Array(5).fill(KEY.down), ...'local', KEY.enter, KEY.enter);
  await t.see(/● local connected/);
  t.close();
  const added = await cli(['server', 'add', 'second', '--host', real.host, '--port', real.port, '--user', real.user], real.password ? { PGPASSWORD: real.password } : {});
  if (!real.password) assert.match(added.stdout, /Saved second: PostgreSQL \d/);
  assert.match((await cli(['server', 'list'])).stdout, /local +\w+@/);
  assert.match((await cli(['status', '--server', 'local', '--database', 'postgres'])).stderr, /does not hold Casa Alameda/);
  if (real.password) assert.ok(!JSON.stringify([added, readConfig()]).includes(real.password));
});
test('deploy: a taken name is refused while typing, the review runs, and the password shows on request', { skip }, async () => {
  const name = `casa_test_ui${process.pid}`;
  saveServer({ name: 'local', ...real, password: undefined });
  if (real.password) savePassword({ ...real, port: Number(real.port) }, real.password);
  const server = readConfig().servers[0];
  try {
    const typed = open({}, [['home'], ['deployName']]);
    await typed.press(...Array(12).fill(KEY.back), ...'postgres');
    await typed.see(/! postgres exists and is not a Casa Alameda database/);
    await typed.press('_', '9');
    await typed.see(/✓ This name is free/);
    typed.close();
    const t = open({}, [['home'], ['deployReview', { server, database: name, edition: 'small', asOf: casa.asOfMoment('2023-07-01') }]]);
    await t.see(new RegExp(`${name}_reader`));
    await t.press(KEY.enter);
    await t.see(/Simulate the years/);
    const end = await t.see(/Done\. /, 60);
    assert.match(end, /Password +••••/);
    await t.press('s');
    const password = (await t.see(/Password +\w{24}/)).match(/Password +(\w{24})/)[1];
    assert.ok(!readFileSync(join(home, 'casa', 'config.json'), 'utf8').includes(password));
    t.close();
    const r = open({}, [['home'], ['refresh', { server, databases: [name], asOf: casa.asOfMoment('2023-07-13') }]]);
    assert.match(await r.see(/Done\. /, 60), /Earlier days did not change/);
    r.close();
    assert.match((await cli(['list'])).stdout, new RegExp(`! ${name} +small · \\d+ MB · \\d+ days old · by hand`));
    const none = await cli(['deploy', '--server', 'local', '--database', `${name}b`, '--yes']);
    assert.match(none.stderr, /Set CASA_READER_PASSWORD/);
    const listed = await cli(['doctor', '--server', 'local']);
    assert.equal(listed.code, 1);
    assert.match(listed.stdout, new RegExp(`! ${name} +\\d+ days behind`));
  } finally {
    const { ask } = await import('../lib/psql.mjs');
    await ask({ ...real, database: 'postgres' }, `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await ask({ ...real, database: 'postgres' }, `DROP ROLE IF EXISTS ${name}_reader`);
  }
});
