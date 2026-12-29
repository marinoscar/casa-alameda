import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { parseQueries } from '../knecta/lib/verified-queries.mjs';
import { METRICS, QUERY_DATASETS, buildModel } from '../knecta/model.mjs';

const [model] = buildModel('casa_alameda').semantic_model;
const questions = parseQueries(readFileSync(new URL('../knecta/questions.yaml', import.meta.url), 'utf8'));
const sets = new Map(model.datasets.map((d) => [d.name, new Set(d.fields.map((f) => f.name))]));

test('the model names every dataset, relationship and metric once, and only fields that exist', () => {
  for (const list of [model.datasets, model.relationships, model.metrics]) assert.equal(new Set(list.map((x) => x.name)).size, list.length);
  for (const r of model.relationships) assert.ok(sets.get(r.from)?.has(r.from_columns[0]) && sets.get(r.to)?.has(r.to_columns[0]), r.name);
  for (const m of METRICS) for (const [, d, f] of m.expression.dialects[0].expression.matchAll(/\b([a-z_]+)\.([a-z_]+)\b/g)) assert.ok(sets.get(d)?.has(f), `${m.name}: ${d}.${f}`);
});

test('every question is there once', () => {
  assert.ok(questions.length >= 40);
  assert.equal(new Set(questions.map((q) => q.question)).size, questions.length);
});

// CASA_KNECTA_DATABASE names a loaded database: every relationship, metric and question is run on it
const database = process.env.CASA_KNECTA_DATABASE;
const run = promisify(execFile);
const ask = async (sql) => (await run('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-d', database, '-c', sql], { maxBuffer: 1 << 26 })).stdout.trim();
const withQueries = (sql) => { const used = QUERY_DATASETS.filter((q) => new RegExp(`\\b${q.name}\\b`).test(sql)); return used.length ? `WITH ${used.map((q) => `${q.name} AS (${q.sql})`).join(', ')} ${sql}` : sql; };
const each = async (list, work) => { const wrong = []; const left = [...list]; await Promise.all([1, 2, 3, 4].map(async () => { for (let x = left.pop(); x; x = left.pop()) { const problem = await work(x).catch((e) => e.message.split('\n').find((l) => l.startsWith('ERROR')) ?? e.message); if (problem) wrong.push(`${x.name ?? x.id}: ${problem}`); } })); return wrong; };
const relation = (name) => { const d = model.datasets.find((x) => x.name === name); return d.source.startsWith('SELECT') ? `(${d.source}) ${name}` : `${d.source.split('.').slice(1).join('.')} ${name}`; };

test('every relationship joins to one row, and most rows find theirs', { skip: !database }, async () => {
  assert.deepEqual(await each(model.relationships, async (r) => {
    const [double, found] = (await ask(`SELECT (SELECT count(*) FROM (SELECT ${r.to_columns[0]} FROM ${relation(r.to)} WHERE ${r.to_columns[0]} IS NOT NULL GROUP BY 1 HAVING count(*) > 1) x), (SELECT round(avg((EXISTS (SELECT 1 FROM ${relation(r.to)} WHERE ${r.to}.${r.to_columns[0]} = f.v))::int), 3) FROM (SELECT DISTINCT ${r.from_columns[0]} AS v FROM ${relation(r.from)} WHERE ${r.from_columns[0]} IS NOT NULL LIMIT 5000) f)`)).split('|').map(Number);
    return double ? `${double} values are there twice` : found < 0.6 ? `only ${found} of the values are found` : null;
  }), []);
});

test('every metric and question gives an answer', { skip: !database }, async () => {
  assert.deepEqual(await each(METRICS, async (m) => { const sql = m.expression.dialects[0].expression; const from = sql.match(/([a-z_]+)\.[a-z_]+/)[1]; return (await ask(`SELECT ${sql} FROM ${relation(from)}`)) ? null : 'empty'; }), []);
  assert.deepEqual(await each(questions, async (q) => ((await ask(withQueries(q.sql))) ? null : 'no rows')), []);
});
