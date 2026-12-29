// Deploy, doctor and the tunnel. Most need a PostgreSQL whose user may do everything: CASA_TEST_DATABASE=1 npm test
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, test } from 'node:test';
import * as casa from '../lib/api.mjs';
import { doctor } from '../lib/doctor.mjs';
import { ask, send } from '../lib/psql.mjs';
import { createWith, deploy, greet, makePassword, nameProblem, readerOf, verifierOf } from '../lib/server.mjs';
import { openTunnel } from '../cli/tunnel.mjs';

const skip = process.env.CASA_TEST_DATABASE ? false : 'set CASA_TEST_DATABASE=1 to run it';
const start = { database: 'postgres' };
const id = `casa_test_s${process.pid}`;
const database = `${id}_new`;
const early = casa.asOfMoment('2023-07-01');
const folder = mkdtempSync(join(tmpdir(), 'casa-server-'));
/** Everything on the server that a run could leave behind, or harm. */
const server = async () => JSON.stringify([await ask(start, `SELECT datname, datacl, shobj_description(oid, 'pg_database') FROM pg_database WHERE datname LIKE '${id}%' ORDER BY 1`), await ask(start, `SELECT rolname FROM pg_roles WHERE rolname LIKE '${id}%' ORDER BY 1`)]);
/** A folder with programs of our own, first on the PATH. */
async function withPrograms(programs, work, only) {
  const bin = mkdtempSync(join(folder, 'bin-'));
  for (const [name, text] of Object.entries(programs)) { writeFileSync(join(bin, name), text); chmodSync(join(bin, name), 0o755); }
  const path = process.env.PATH;
  process.env.PATH = only ? bin : bin + delimiter + path;
  try { return await work(); } finally { process.env.PATH = path; }
}
const find = ({ rows }, name) => rows.find((r) => r.name === name);

before(async () => { if (!skip) await send(start, [`CREATE DATABASE ${id}_other;\n`, `CREATE ROLE ${id}_admin LOGIN CREATEDB CREATEROLE PASSWORD 'Admin-4711-test';\n`, `CREATE ROLE ${id}_guest LOGIN PASSWORD 'Guest-4711-test';\n`]); });
after(async () => {
  if (!skip) {
    for (const [name] of await ask(start, `SELECT datname FROM pg_database WHERE datname LIKE '${id}%'`)) await ask(start, `DROP DATABASE ${name} WITH (FORCE)`);
    for (const [name] of await ask(start, `SELECT rolname FROM pg_roles WHERE rolname LIKE '${id}%'`)) await ask(start, `DROP ROLE ${name}`);
  }
  rmSync(folder, { recursive: true, force: true });
});

test('names and passwords', () => {
  for (const good of ['casa_alameda', '_x', 'a'.repeat(50)]) assert.equal(nameProblem(good), '');
  for (const wrong of ['', 'Casa', '1a', 'a-b', 'a b', 'a;drop', 'pg_x', 'a'.repeat(51), 'a\n']) assert.notEqual(nameProblem(wrong), '', wrong);
  // The example of RFC 7677
  assert.equal(verifierOf('pencil', Buffer.from('W22ZaJ0SNY7soEsUEjb6gQ==', 'base64')), 'SCRAM-SHA-256$4096:W22ZaJ0SNY7soEsUEjb6gQ==$WG5d8oPm3OtcPnkdi4Uo7BkeZkBFzpcXkuLmtbsT4qY=:wfPLwcE6nTWhTAmQ7tl2KeoiWGPlZqQxSrmfPwDl2dU=');
  assert.match(makePassword(), /^\w{24}$/);
});
test('a tunnel is opened by ssh, once, and says why when it is not', async () => {
  const forward = `#!${process.execPath}
const [local, , host, port] = process.argv[process.argv.indexOf('-L') + 1].split(':').slice(1).reduce((a, x, i) => (i ? [a[0], 0, ...a.slice(2), x] : [x, 0]), []);
if (process.argv.at(-1) !== 'me@bastion') { console.error('Permission denied (publickey).'); process.exit(255); }
require('net').createServer((s) => s.pipe(require('net').connect(port, host)).pipe(s)).listen(local, '127.0.0.1');`;
  await withPrograms({ ssh: forward }, async () => {
    assert.ok((await openTunnel({ ssh: 'me@bastion', host: 'localhost', port: 5432 })).port > 0);
    await assert.rejects(openTunnel({ ssh: 'you@bastion', host: 'localhost' }), { code: 'SSH', message: /Permission denied/ });
  });
  await assert.rejects(openTunnel({ ssh: '-oProxyCommand=x', host: 'localhost' }), { code: 'SSH' });
});
test('the doctor finds what is missing here, and names the fix', async () => {
  const none = await withPrograms({}, () => doctor({ connection: start, neededGb: 1e9 }), true);
  assert.equal(none.ok, false);
  for (const name of ['PostgreSQL client', 'Backups', 'Disk space']) { assert.notEqual(find(none, name).mark, 'ok', name); assert.ok(find(none, name).fix); }
  const away = await withPrograms({ psql: '#!/bin/sh\n[ "$1" = --version ] && echo "psql (PostgreSQL) 17.1" && exit 0\necho "psql: error: connection to server failed: Connection refused" >&2; exit 2\n' }, () => doctor({ connection: { host: 'x' } }));
  assert.equal(find(away, 'Connection').mark, 'bad');
  assert.match(find(away, 'Connection').fix, /firewall/);
});
test('a deploy that is stopped or fails leaves the server as it was', { skip }, async () => {
  const was = await server();
  await Promise.all(['create', 'simulate', 'write', 'login', 'check'].map(async (step, i) => {
    const stopper = new AbortController();
    await assert.rejects(deploy(start, { database: `${id}_stop${i}`, asOf: early, signal: stopper.signal, onStep: (p) => { if (p.step === step) stopper.abort(); } }), { code: 'ABORTED' }, step);
  }));
  await assert.rejects(createWith(start, { database, password: makePassword() }, async (c) => { await ask(c, 'CREATE TABLE half (x int)'); throw new Error('no space'); }), /no space/);
  await assert.rejects(deploy(start, { database, password: 'short' }), { code: 'WEAK_PASSWORD' });
  assert.equal(await server(), was);
});
test('a database that is not ours, or a login that is there, is never touched', { skip }, async () => {
  await send({ database: `${id}_other` }, ['CREATE TABLE mine (x int); INSERT INTO mine VALUES (1);\n']);
  await send(start, [`CREATE ROLE ${id}_x_reader;\n`]);
  const was = await server();
  await assert.rejects(deploy(start, { database: `${id}_other` }), { code: 'TAKEN', message: /not a Casa Alameda database/ });
  await assert.rejects(deploy(start, { database: `${id}_x` }), { code: 'TAKEN', message: /login/ });
  assert.equal(await server(), was);
  assert.deepEqual(await ask({ database: `${id}_other` }, 'SELECT * FROM mine'), [['1']]);
});
test('one run gives a database that is ready, made by a user who is no superuser', { skip }, async () => {
  const admin = { ...start, user: `${id}_admin`, password: 'Admin-4711-test' };
  assert.equal((await greet(admin)).mayCreateLogins, true);
  const made = await deploy(admin, { database, asOf: early });
  assert.equal(made.reader, readerOf(database));
  assert.equal((await casa.status({ ...admin, database })).asOf, early);
  await assert.rejects(deploy(admin, { database }), { code: 'TAKEN', message: /already holds Casa Alameda/ });

  const reader = { database, user: made.reader, password: made.password };
  assert.ok(Number((await ask(reader, 'SELECT count(*) FROM sales.register_sales'))[0][0]) > 1000);
  await assert.rejects(ask(reader, 'SELECT * FROM sample_meta.data_info'), { code: 'PERMISSION' });
  for (const sql of ['DELETE FROM operations.shops', 'CREATE TABLE public.x (y int)', 'SET default_transaction_read_only = off; DELETE FROM operations.shops', 'SET default_transaction_read_only = off; CREATE TABLE public.x (y int)']) await assert.rejects(ask(reader, sql), sql);
  await assert.rejects(ask({ database, user: `${id}_guest`, password: 'Guest-4711-test' }, 'SELECT 1'), 'only its reader may connect');
});
test('the doctor finds what is wrong on the server', { skip }, async () => {
  const old = await withPrograms({ pg_dump: '#!/bin/sh\necho "pg_dump (PostgreSQL) 9.6.1"\n' }, () => doctor({ connection: start }));
  assert.match(find(old, 'Backups').text, /older than the server/);
  assert.match(find(old, database).text, /days behind/);
  assert.match(find(old, database).fix, new RegExp(`refresh --database ${database}`));
  assert.equal(find(old, `${id}_other`), undefined);
  const guest = await doctor({ connection: { ...start, user: `${id}_guest`, password: 'Guest-4711-test' } });
  assert.match(find(guest, 'Your rights').text, /may not create databases or logins/);
  await send(start, [`GRANT CONNECT ON DATABASE ${database} TO ${id}_guest;\n`]);
  await send({ database }, [`GRANT USAGE ON SCHEMA sample_meta TO ${id}_guest;\nGRANT SELECT ON sample_meta.data_info TO ${id}_guest;\n`]);
  assert.match(find(await doctor({ connection: { ...start, user: `${id}_guest`, password: 'Guest-4711-test' } }), database).text, /could not be checked: permission denied/);
  await ask({ database }, 'DELETE FROM finance.journal_lines WHERE ctid IN (SELECT ctid FROM finance.journal_lines LIMIT 1)').catch(() => ask({ database }, 'UPDATE sample_meta.data_info SET kit_version = 0'));
  assert.notEqual(find(await doctor({ connection: start }), database).mark, 'ok');
});
