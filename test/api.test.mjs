// The API that other programs use. The first tests need nothing; the others a PostgreSQL: CASA_TEST_DATABASE=1 npm test
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import * as casa from 'casa-alameda';
import { ask, envOf } from '../lib/psql.mjs';

const skip = process.env.CASA_TEST_DATABASE ? false : 'set CASA_TEST_DATABASE=1 to run it';
const database = `casa_test_api_${process.pid}`;
const early = casa.asOfMoment('2023-07-01'); // half a year: seconds, not a minute
const server = { database: 'postgres' };

test('the simulator needs no package', () => {
  for (const file of readdirSync(new URL('../lib/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.mjs'))) {
    for (const [, from] of readFileSync(new URL(`../lib/${file}`, import.meta.url), 'utf8').matchAll(/^(?:import|export) .*?from '([^']+)'/gm)) assert.match(from, /^(node:|\.)/, `${file} imports ${from}`);
  }
});
test('a password goes through the environment, and only what is given replaces the variables', () => {
  const env = envOf({ host: 'db.example.com', password: 'secret' });
  assert.equal(env.PGHOST, 'db.example.com');
  assert.equal(env.PGPASSWORD, 'secret');
  assert.equal(env.PGUSER, process.env.PGUSER);
});
test('a server that is not there, and a stop before the start, are told apart', async () => {
  await assert.rejects(casa.read({ host: '127.0.0.1', port: 1 }), { code: 'UNREACHABLE' });
  await assert.rejects(casa.load({}, { signal: AbortSignal.abort() }), { code: 'ABORTED' });
  await assert.rejects(casa.load({}, { edition: 'huge' }), { code: 'EDITION' });
});

before(async () => { if (!skip) await ask(server, `CREATE DATABASE ${database}`); });
after(async () => { if (!skip) await ask(server, `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`); });

test('a load that is stopped leaves nothing, while simulating and while writing', { skip }, async () => {
  for (const at of ['simulate', 'write']) {
    const stopper = new AbortController();
    await assert.rejects(casa.load({ database }, { asOf: early, signal: stopper.signal, onProgress: ({ step, done }) => { if (step === at && done > 0) stopper.abort(); } }), { code: 'ABORTED' });
    assert.equal(await casa.read({ database }), null);
  }
});
test('load, refresh, check and status give data and progress, and print nothing', { skip }, async () => {
  const seen = [];
  await assert.rejects(casa.refresh({ database }), { code: 'NOT_CASA' });
  const result = await casa.load({ database }, { asOf: early, onProgress: (p) => seen.push(p) });
  assert.deepEqual(result, { asOf: early, edition: 'small', seed: 'alameda' });
  assert.deepEqual([...new Set(seen.map((p) => p.step))], ['simulate', 'write', 'finish']);
  for (const p of seen) assert.ok(p.done >= 0 && p.done <= p.total, JSON.stringify(p));
  assert.deepEqual(seen.at(-1), { step: 'finish', done: 1, total: 1 });
  await assert.rejects(casa.load({ database }), { code: 'ALREADY_LOADED' });
  const later = casa.asOfMoment('2023-07-09');
  assert.equal((await casa.refresh({ database }, { asOf: later })).since, early);
  await assert.rejects(casa.refresh({ database }, { asOf: early }), { code: 'NEWER' });
  const status = await casa.status({ database });
  assert.equal(status.asOf, later);
  assert.ok(status.tables.find((t) => t.name === 'sales.register_sales').rows > 100000);
  const checked = await casa.check({ database });
  assert.equal(checked.ok, false);
  assert.match(checked.results[0].wrong, /run refresh/);
  assert.deepEqual(checked.results.slice(1).filter((r) => r.wrong), []);
});
