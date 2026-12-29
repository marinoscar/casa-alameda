// Loads the small edition three ways into databases of its own and compares them. Takes about
// two minutes and needs a PostgreSQL where it may create databases: CASA_TEST_DATABASE=1 npm test
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { asOfMoment, DAY, isoDay, parts } from '../lib/dates.mjs';
import { ALL_TABLES } from '../lib/out.mjs';
import { storiesOf } from '../lib/stories.mjs';

const skip = process.env.CASA_TEST_DATABASE ? false : 'set CASA_TEST_DATABASE=1 to run it';
const run = promisify(execFile);
const kit = (...args) => run(process.execPath, [fileURLToPath(new URL('../casa-alameda.mjs', import.meta.url)), ...args], { maxBuffer: 1 << 24 });
const ask = async (database, sql) => (await run('psql', ['-X', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-d', database, '-c', sql])).stdout.trim();
const [fresh, renewed, reader] = ['fresh', 'renewed', 'reader'].map((x) => `casa_test_${x}_${process.pid}`);
const today = Math.floor(Date.now() / 1000 / DAY);
const end = isoDay(today - 1);

before(async () => {
  if (skip) return;
  for (const d of [fresh, renewed]) await ask('postgres', `CREATE DATABASE ${d}`);
  await ask('postgres', `CREATE ROLE ${reader}`);
  await Promise.all([
    kit('load', '--database', fresh, '--as-of', end, '--reader', reader),
    kit('load', '--database', renewed, '--as-of', isoDay(today - 38)).then(() => kit('refresh', '--database', renewed, '--as-of', isoDay(today - 9))).then(() => kit('refresh', '--database', renewed, '--as-of', end)),
  ]);
});
after(async () => {
  if (skip) return;
  for (const d of [fresh, renewed]) await ask('postgres', `DROP DATABASE IF EXISTS ${d} WITH (FORCE)`);
  await ask('postgres', `DROP ROLE IF EXISTS ${reader}`);
});

test('refreshed data are the same as data loaded today', { skip }, async () => {
  const different = [];
  const waiting = [...ALL_TABLES];
  await Promise.all([1, 2].map(async () => {
    for (let t = waiting.pop(); t; t = waiting.pop()) {
      const sql = `SELECT count(*), coalesce(sum(hashtextextended(x::text, 0)::numeric), 0) FROM ${t.name} x`;
      const [a, b] = await Promise.all([ask(fresh, sql), ask(renewed, sql)]);
      if (a !== b) different.push(t.name);
    }
  }));
  assert.deepEqual(different, []);
});

test('every check passes, and old data do not', { skip }, async () => {
  const { stdout } = await kit('check', '--database', renewed, '--max-age-hours', '60');
  assert.doesNotMatch(stdout, /FAIL/);
  await assert.rejects(kit('check', '--database', renewed, '--max-age-hours', '0.001'), /./);
});

test('every incident can be found in the business tables', { skip }, async () => {
  const faint = [];
  const last = Math.floor(asOfMoment(end) / DAY) - 1;
  for (let year = 2023; year <= parts(last).year; year += 1) {
    for (const s of storiesOf(year, 'small', last)) {
      const [now, usual] = (await ask(fresh, `SELECT (${s.during}), (${s.usual})`)).split('\t').map(Number);
      const factor = now / usual;
      if (!(s.up ? factor >= s.up : factor <= s.down)) faint.push(`${s.title}: ${factor.toFixed(2)}`);
    }
  }
  assert.deepEqual(faint, []);
});

test('the reader sees the business and not the answer key', { skip }, async () => {
  assert.equal(await ask(fresh, `SELECT has_table_privilege('${reader}', 'sales.tickets', 'SELECT'), has_table_privilege('${reader}', 'sales.tickets', 'INSERT'), has_schema_privilege('${reader}', 'sample_meta', 'USAGE')`), 't\tf\tf');
});

test('a second load and an older refresh are refused', { skip }, async () => {
  await assert.rejects(kit('load', '--database', fresh), /already holds/);
  await assert.rejects(kit('refresh', '--database', fresh, '--as-of', '2024-01-01'), /already run up to/);
});
