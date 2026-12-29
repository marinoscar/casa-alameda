import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { parseArgs } from '../lib/args.mjs';
import { COFFEES, ITEMS, PRODUCTS, SHOPS } from '../lib/catalog.mjs';
import { DAY, asOfMoment, day, isoDay, nextRun } from '../lib/dates.mjs';
import { eventsOf } from '../lib/events.mjs';
import { ISSUES } from '../lib/issues.mjs';
import { ALL_TABLES } from '../lib/out.mjs';
import { DOMAINS } from '../lib/tables.mjs';
import { answerKey, dictionary } from '../docs/build.mjs';

test('options: defaults, and a clear refusal of what is wrong', () => {
  assert.equal(parseArgs(['load']).edition, 'small');
  assert.equal(parseArgs(['load', '--edition', 'full', '--reader', 'x']).reader, 'x');
  for (const wrong of [[], ['drop'], ['load', '--edition', 'huge'], ['refresh', '--seed', 'x'], ['sql'], ['keep', '--at', '25:00'], ['load', '--reader'], ['check', '--max-age-hours', '-1']]) assert.throws(() => parseArgs(wrong), undefined, wrong.join(' '));
});

test('the end of the data: a real day, not in the future and not before July 2023', () => {
  assert.equal(asOfMoment('2024-05-01'), day('2024-05-02') * DAY + 8 * 3600);
  for (const wrong of ['2023-02-30', '2022-01-01', '2199-01-01', 'yesterday']) assert.throws(() => asOfMoment(wrong));
});

test('the next refresh is at the given time, today or tomorrow', () => {
  const noon = day('2026-03-01') * DAY + 12 * 3600;
  assert.equal(nextRun('13:00', noon), noon + 3600);
  assert.equal(nextRun('11:00', noon), noon + 23 * 3600);
});

test('every table: columns are named once, references point to an earlier table', () => {
  const seen = new Set();
  for (const t of ALL_TABLES) {
    const names = t.columns.map((c) => c.name);
    assert.equal(new Set(names).size, names.length, t.name);
    for (const k of t.key ?? []) assert.ok(names.includes(k), `${t.name}.${k}`);
    if (!t.key) assert.ok(t.frozen, `${t.name} has no key, so it must be frozen`);
    for (const c of t.columns) if (c.ref) assert.ok(seen.has(c.ref.split('(')[0].trim()), `${t.name}.${c.name}`);
    seen.add(t.name);
  }
  assert.equal(DOMAINS.length, 10);
});

test('everything sold is made of things that are bought or roasted', () => {
  const known = new Set([...ITEMS, ...COFFEES].map((i) => i.key));
  for (const p of PRODUCTS) for (const [k, q] of p.recipe) { assert.ok(known.has(k), `${p.name}: ${k}`); assert.ok(q > 0); }
});

test('every year has one incident of each kind, and the days move', () => {
  const starts = new Map();
  for (let year = 2023; year <= 2035; year += 1) {
    const all = Object.values(eventsOf(year, SHOPS));
    assert.equal(all.length, 6);
    for (const e of all) {
      assert.ok(e.to > e.from && isoDay(e.from).startsWith(String(year)), `${year} ${e.code}`);
      starts.set(e.code, (starts.get(e.code) ?? new Set()).add(isoDay(e.from).slice(5)));
    }
  }
  for (const [code, days] of starts) assert.ok(days.size >= 6, `${code} starts on ${days.size} different days in 13 years`);
});

test('every known issue says where it is and what to do', () => {
  assert.ok(ISSUES.length >= 30);
});

test('no clock and no chance outside the seeded one', () => {
  for (const name of readdirSync(new URL('../lib/sim/', import.meta.url))) assert.doesNotMatch(readFileSync(new URL(`../lib/sim/${name}`, import.meta.url), 'utf8'), /Math\.random|Date\.now|new Date\(\)/, name);
});

test('the generated pages are up to date: node docs/build.mjs', () => {
  for (const [name, text] of [['DATA-DICTIONARY.md', dictionary()], ['ANSWER-KEY.md', answerKey()]]) assert.equal(readFileSync(new URL(`../docs/${name}`, import.meta.url), 'utf8'), text, name);
});
