#!/usr/bin/env node
/**
 * Casa Alameda: an invented coffee company whose data always run up to now.
 * Node 22 or later, no packages. All commands but `sql` need psql, which reads PGHOST,
 * PGPORT, PGUSER, PGPASSWORD and PGDATABASE as usual. See README.md.
 *
 * Exit codes: 0 done, 1 failed or a check did not pass, 2 wrong usage.
 */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from './lib/args.mjs';
import { CHECKS } from './lib/checks.mjs';
import { DAY, asOfMoment, isoTime, nextRun } from './lib/dates.mjs';
import { Out } from './lib/out.mjs';
import { KIT_VERSION, simulate } from './lib/simulate.mjs';
import { sqlOf } from './lib/sql.mjs';

const USAGE = `Usage: node casa-alameda.mjs <command> [options]
  load      creates the data in an empty database     --edition small|full  --reader <role>  --seed <text>  --as-of YYYY-MM-DD
  refresh   adds what happened since; run it daily    --as-of YYYY-MM-DD
  check     is it current, and does it add up?        --max-age-hours <30>
  status    up to when, and how much it holds
  keep      loads if empty, then refreshes every day  --at <HH:MM, UTC>  and the options of load
  sql       writes a file for psql instead            --out <file.sql>   and the options of load
All but sql take --database <name> (or PGDATABASE). Without --as-of the data end now.`;

const psqlArgs = (opts) => ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...(opts.database ? ['-d', opts.database] : [])];
const noPsql = 'psql was not found. Install the PostgreSQL client, or use the sql command.';

function ask(opts, sql) {
  const result = spawnSync('psql', [...psqlArgs(opts), '-At', '-F', '\t', '-c', sql], { encoding: 'utf8' });
  if (result.error) throw new Error(result.error.code === 'ENOENT' ? noPsql : result.error.message);
  if (result.status !== 0) throw new Error(result.stderr.trim() || 'psql failed');
  return result.stdout.split('\n').filter(Boolean).map((line) => line.split('\t'));
}
const holdsData = (opts) => ask(opts, "SELECT to_regclass('sample_meta.data_info') IS NOT NULL")[0][0] === 't';
function loaded(opts) {
  const [row] = holdsData(opts) ? ask(opts, "SELECT kit_version, seed, edition, extract(epoch FROM as_of)::bigint FROM sample_meta.data_info WHERE kit = 'casa-alameda'") : [];
  if (!row) throw new Error('This database does not hold Casa Alameda. Use load, into an empty database.');
  if (Number(row[0]) !== KIT_VERSION) throw new Error(`The data were loaded by version ${row[0]} of the kit; this is version ${KIT_VERSION}. Load them again into an empty database.`);
  return { seed: row[1], edition: row[2], since: Number(row[3]) };
}

async function toPsql(opts, pieces) {
  const child = spawn('psql', psqlArgs(opts), { stdio: ['pipe', 'inherit', 'inherit'] });
  let over = false;
  const ended = new Promise((done, fail) => {
    child.on('error', (error) => { over = true; fail(new Error(error.code === 'ENOENT' ? noPsql : error.message)); });
    child.on('close', (code) => { over = true; if (code === 0) done(); else fail(new Error('psql stopped with an error. Nothing was changed.')); });
  });
  child.stdin.on('error', () => {}); // psql ended early: `ended` says why
  const send = async () => {
    for await (const piece of pieces) { if (over) return; if (!child.stdin.write(piece)) await Promise.race([once(child.stdin, 'drain'), ended]); }
    child.stdin.end();
  };
  await Promise.all([ended, send()]);
}
async function toFile(path, pieces) {
  const temporary = `${path}.${process.pid}.tmp`;
  try {
    const stream = createWriteStream(temporary);
    await once(stream, 'open');
    for await (const piece of pieces) if (!stream.write(piece)) await once(stream, 'drain');
    stream.end();
    await once(stream, 'close');
    renameSync(temporary, path);
  } finally { rmSync(temporary, { force: true }); }
}

/** Makes the rows in a folder of its own and hands the SQL to `deliver`. */
async function make(mode, settings, deliver) {
  const folder = mkdtempSync(join(tmpdir(), 'casa-alameda-'));
  try {
    const out = new Out(folder, mode === 'refresh' ? Math.floor(settings.since / DAY) - 1 : null);
    if (process.stderr.isTTY) process.stderr.write('Simulating');
    simulate({ ...settings, out, progress: (month) => { if (process.stderr.isTTY && month.endsWith('01')) process.stderr.write(` ${month.slice(0, 4)}`); } });
    out.close();
    if (process.stderr.isTTY) process.stderr.write('. Writing.\n');
    await deliver(sqlOf(mode, { ...settings, out }));
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
async function fill(opts, mode, asOf) {
  const settings = mode === 'load' ? opts : { ...loaded(opts), reader: '' };
  if (mode === 'refresh' && asOf < settings.since) throw new Error(`The data already run up to ${isoTime(settings.since)}.`);
  if (mode === 'load' && holdsData(opts)) throw new Error('This database already holds Casa Alameda. Use refresh.');
  await make(mode, { ...settings, asOf }, (pieces) => toPsql(opts, pieces));
}

function check(opts) {
  const info = loaded(opts);
  const age = (Date.now() / 1000 - info.since) / 3600;
  let failed = 0;
  const report = (wrong, title) => { if (wrong) failed += 1; console.log(`${wrong ? 'FAIL' : 'PASS'}  ${title}${wrong ? `: ${wrong}` : ''}`); };
  console.log(`Data up to ${isoTime(info.since)}, ${info.edition} edition`);
  report(age > opts.maxAgeHours ? `they are ${Math.floor(age)} hours old; run refresh` : '', `The data are at most ${opts.maxAgeHours} hours old`);
  for (const [title, sql] of CHECKS) { const wrong = Number(ask(opts, sql)[0][0]); report(wrong ? `${wrong} wrong` : '', title); }
  return failed ? 1 : 0;
}
function status(opts) {
  const info = loaded(opts);
  const age = (Date.now() / 1000 - info.since) / 3600;
  console.log(`Data up to ${isoTime(info.since)} (${age.toFixed(1)} hours ago), ${info.edition} edition, seed ${info.seed}, database ${ask(opts, 'SELECT pg_size_pretty(pg_database_size(current_database()))')[0][0]}`);
  for (const [schema, tables] of ask(opts, "SELECT n.nspname, string_agg(c.relname || ' ' || to_char(greatest(c.reltuples, 0), 'FM999,999,999'), ', ' ORDER BY c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname !~ '^(pg_|information_schema|sample_meta|public)' GROUP BY 1 ORDER BY 1")) console.log(`  ${schema.padEnd(11)}${tables}`);
  return 0;
}

const log = (text) => console.log(`${new Date().toISOString().slice(0, 19)}Z  ${text}`);
async function keep(opts) {
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
  for (;;) {
    let wait = 300;
    try {
      const first = !holdsData(opts);
      const asOf = asOfMoment('');
      await fill(opts, first ? 'load' : 'refresh', asOf);
      log(`${first ? 'Loaded' : 'Refreshed'}: the data now run up to ${isoTime(asOf)}.`);
      if (check(opts)) log('A check did not pass. See the FAIL lines above.');
      const now = Date.now() / 1000;
      wait = nextRun(opts.at, now) - now;
      log(`Next refresh at ${isoTime(nextRun(opts.at, now))}.`);
    } catch (error) { log(`${error.message} Trying again in 5 minutes.`); }
    await sleep(wait * 1000);
  }
}
async function main(opts) {
  if (opts.command === 'check') return check(opts);
  if (opts.command === 'status') return status(opts);
  if (opts.command === 'keep') return keep(opts);
  const asOf = asOfMoment(opts.asOf);
  if (opts.command === 'sql') {
    await make('load', { ...opts, asOf }, (pieces) => toFile(resolve(opts.out), pieces));
    console.log(`Wrote ${opts.out}, up to ${isoTime(asOf)}. Load it with: psql -d <empty database> -f ${opts.out}`);
    return 0;
  }
  await fill(opts, opts.command, asOf);
  console.log(`${opts.command === 'load' ? 'Loaded' : 'Refreshed'}: the data now run up to ${isoTime(asOf)}.`);
  return 0;
}

let opts;
try {
  opts = parseArgs(process.argv.slice(2));
  if (opts.asOf) asOfMoment(opts.asOf);
} catch (error) {
  console.error(`${error.message}\n${USAGE}`);
  process.exit(2);
}
if (opts.command === 'help') { console.log(USAGE); process.exit(0); }
try { process.exitCode = await main(opts); } catch (error) { console.error(error.message); process.exitCode = 1; }
