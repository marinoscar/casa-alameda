// Backup and restore. They need a PostgreSQL, and client programs as new as it is: CASA_TEST_DATABASE=1 npm test
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, test } from 'node:test';
import * as casa from '../lib/api.mjs';
import { backup, backupsIn, restore } from '../lib/backup.mjs';
import { ask, send } from '../lib/psql.mjs';
import { deploy } from '../lib/server.mjs';

const skip = process.env.CASA_TEST_DATABASE ? false : 'set CASA_TEST_DATABASE=1 to run it';
const start = { database: 'postgres' };
const id = `casa_test_b${process.pid}`;
const first = { database: `${id}_a` };
const folder = mkdtempSync(join(tmpdir(), 'casa-backup-'));
let made;
/** Every row of every table, and every definition and description. */
async function everything(connection) {
  const tables = (await ask(connection, "SELECT schemaname || '.' || quote_ident(tablename) FROM pg_tables WHERE schemaname !~ '^(pg_|information_schema)' ORDER BY 1")).map(([t]) => t);
  const rows = await ask(connection, tables.map((t) => `SELECT '${t}', count(*), sum(hashtextextended(t::text, 0)) FROM ${t} t`).join(' UNION ALL ') + ' ORDER BY 1');
  const rest = await ask(connection, "SELECT c.oid::regclass::text, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, col_description(c.oid, a.attnum), obj_description(c.oid) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 WHERE c.relkind IN ('r', 'i') AND n.nspname !~ '^(pg_|information_schema)' ORDER BY 1, 2");
  return { rows, rest: createHash('sha256').update(JSON.stringify(rest)).digest('hex'), described: rest.filter((r) => r[4]).length };
}
before(async () => { if (!skip) { await deploy(start, { ...first, asOf: casa.asOfMoment('2023-07-01') }); await send(first, ["CREATE TABLE sales.my_own (x int, t text);\nINSERT INTO sales.my_own VALUES (1, 'café');\nCOMMENT ON TABLE sales.my_own IS 'mine';\n"]); made = await backup(first, { folder }); } });
after(async () => {
  if (!skip) {
    for (const [name] of await ask(start, `SELECT datname FROM pg_database WHERE datname LIKE '${id}%'`)) await ask(start, `DROP DATABASE ${name} WITH (FORCE)`);
    for (const [name] of await ask(start, `SELECT rolname FROM pg_roles WHERE rolname LIKE '${id}%'`)) await ask(start, `DROP ROLE ${name}`);
  }
  rmSync(folder, { recursive: true, force: true });
});
const count = async () => (await ask(start, `SELECT (SELECT count(*) FROM pg_database WHERE datname LIKE '${id}%'), (SELECT count(*) FROM pg_roles WHERE rolname LIKE '${id}%')`))[0].join();

test('a restored database equals the one that was backed up, and has a login of its own', { skip }, async () => {
  assert.deepEqual(backupsIn(folder).map((b) => [b.path, b.database, b.bytes]), [[made.path, first.database, made.bytes]]);
  const again = await restore(start, { path: made.path, database: `${id}_b` });
  const [one, two] = await Promise.all([everything(first), everything({ database: `${id}_b` })]);
  assert.ok(one.described > 50);
  assert.deepEqual(two, one);
  assert.deepEqual(await ask({ database: `${id}_b`, user: again.reader, password: again.password }, 'SELECT t FROM sales.my_own'), [['café']]);
  await assert.rejects(ask({ database: `${id}_b`, user: again.reader, password: again.password }, 'SELECT * FROM sample_meta.data_info'), { code: 'PERMISSION' });
});
test('a restore never writes into a database that is there, and a stopped one leaves nothing', { skip }, async () => {
  const was = await count();
  await assert.rejects(restore(start, { path: made.path, database: first.database }), { code: 'TAKEN' });
  const stopper = new AbortController();
  await assert.rejects(restore(start, { path: made.path, database: `${id}_c`, signal: stopper.signal, onStep: (p) => { if (p.step === 'restore' && p.done > 0) stopper.abort(); } }), { code: 'ABORTED' });
  const half = join(folder, 'half.dump');
  const whole = readFileSync(made.path);
  writeFileSync(half, whole.subarray(0, whole.length / 2));
  await assert.rejects(restore(start, { path: half, database: `${id}_c` }), { code: 'DAMAGED' });
  rmSync(half);
  assert.equal(await count(), was);
});
test('a stopped backup, or a pg_dump that is too old, leaves no file', { skip }, async () => {
  const other = join(folder, 'other');
  for (const step of ['dump', 'verify']) {
    const stopper = new AbortController();
    await assert.rejects(backup(first, { folder: other, signal: stopper.signal, onStep: (p) => { if (p.step === step) setTimeout(() => stopper.abort(), 30); } }), { code: 'ABORTED' });
    assert.deepEqual(readdirSync(other), []);
  }
  const bin = join(folder, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'pg_dump'), '#!/bin/sh\necho "pg_dump (PostgreSQL) 9.6.1"\n');
  chmodSync(join(bin, 'pg_dump'), 0o755);
  const path = process.env.PATH;
  process.env.PATH = bin + delimiter + path;
  try { await assert.rejects(backup(first, { folder: join(folder, 'never') }), { code: 'OLD_CLIENT', message: /To fix it/ }); } finally { process.env.PATH = path; }
  assert.equal(existsSync(join(folder, 'never')), false);
  await assert.rejects(backup(start, { folder }), { code: 'NOT_CASA' });
  await assert.rejects(backup(first, { path: made.path }), { code: 'EXISTS' });
});
