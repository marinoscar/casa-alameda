#!/usr/bin/env node
/**
 * Casa Alameda: an invented coffee company whose data always run up to now.
 * Without a command it opens the terminal UI. All commands but `sql` need psql. Without a saved
 * server they use PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE. See README.md.
 * This file and lib/ work without the packages, as in the Docker image; cli/ is loaded when needed.
 *
 * Exit codes: 0 done, 1 failed or a check did not pass, 2 wrong usage.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import * as casa from './lib/api.mjs';
import { COMMANDS, parseArgs } from './lib/args.mjs';
import { asOfMoment, isoTime, nextRun } from './lib/dates.mjs';

const USAGE = `Usage: casa-alameda [command] [options]      without a command: the menu
A database of its own
  deploy    creates a database with the data and a read-only login, then checks it
                                                      --database <name>  --edition small|full  --yes
  list      your Casa Alameda databases, and how old each is
  schedule  refreshes a database every day            --database <name>  --daily HH:MM (time here) | --off | --docker
  backup    writes a database to a file                --database <name>  --out <file>
  restore <file>                                      --database <new name>
  rebuild   a new history under the same name; the old database is kept as <name>_old
                                                      --database <name> | --all  --disconnect  --yes
  remove    deletes a database and its login          --database <name>  --confirm <name>
  update    the newest version of this tool           --rebuild also rebuilds the databases that need it
  doctor    is everything there that the tool needs?
Data
  load      creates the data in an empty database     --edition small|full  --reader <role>  --seed <text>  --as-of YYYY-MM-DD
  refresh   adds what happened since; run it daily    --as-of YYYY-MM-DD  --all
  check     is it current, and does it add up?        --max-age-hours <30>
  status    up to when, and how much it holds
  keep      loads if empty, then refreshes every day  --at <HH:MM, UTC>  and the options of load
  sql       writes a file for psql instead            --out <file.sql>   and the options of load
Servers
  server add <name>     --host <address> --user <user>  --port <5432>  --encryption prefer|require|verify-full|disable
                        --start-database <postgres>  --save-password  --ssh <user@host>
  server list | server use <name> | server remove <name>

The commands take --server <name> and --database <name>. Without --server: PGHOST and the other PG
variables when they are set, else the server you used last. Without --as-of the data end now.`;
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const connection = {};
const stopper = new AbortController();
/** Years while it simulates, then "Writing", for a person who waits. */
function progress() {
  if (!process.stderr.isTTY) return undefined;
  let last = '';
  return ({ step, done }) => {
    const text = step === 'simulate' ? (done % 12 === 0 ? ` ${2023 + done / 12}` : '') : step === 'write' ? '. Writing.\n' : '';
    if (text && text !== last) process.stderr.write(last ? text : `Simulating${text}`);
    if (text) last = text;
  };
}
const options = (opts, asOf) => ({ edition: opts.edition, seed: opts.seed, reader: opts.reader, asOf, signal: stopper.signal, onProgress: progress() });

async function check(opts) {
  const { info, ok, results } = await casa.check(connection, { maxAgeHours: opts.maxAgeHours, signal: stopper.signal });
  console.log(`Data up to ${isoTime(info.asOf)}, ${info.edition} edition`);
  for (const { title, wrong } of results) console.log(`${wrong ? 'FAIL' : 'PASS'}  ${title}${wrong ? `: ${wrong}` : ''}`);
  return ok ? 0 : 1;
}
async function status() {
  const s = await casa.status(connection, { signal: stopper.signal });
  console.log(`Data up to ${isoTime(s.asOf)} (${((Date.now() / 1000 - s.asOf) / 3600).toFixed(1)} hours ago), ${s.edition} edition, seed ${s.seed}, database ${Math.round(s.bytes / 1048576)} MB`);
  const schemas = Map.groupBy(s.tables, (t) => t.name.split('.')[0]);
  for (const [schema, tables] of schemas) console.log(`  ${schema.padEnd(11)}${tables.map((t) => `${t.name.split('.')[1]} ${t.rows.toLocaleString('en-US')}`).join(', ')}`);
  return 0;
}

const log = (text) => console.log(`${new Date().toISOString().slice(0, 19)}Z  ${text}`);
async function keep(opts) {
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
  for (;;) {
    let wait = 300;
    try {
      const first = !(await casa.read(connection));
      const asOf = asOfMoment('');
      await casa[first ? 'load' : 'refresh'](connection, options(opts, asOf));
      log(`${first ? 'Loaded' : 'Refreshed'}: the data now run up to ${isoTime(asOf)}.`);
      if (await check(opts)) log('A check did not pass. See the FAIL lines above.');
      const now = Date.now() / 1000;
      wait = nextRun(opts.at, now) - now;
      log(`Next refresh at ${isoTime(nextRun(opts.at, now))}.`);
    } catch (error) { log(`${error.message} Trying again in 5 minutes.`); }
    await sleep(wait * 1000);
  }
}
async function main(opts) {
  if (opts.command === 'check') return check(opts);
  if (opts.command === 'status') return status();
  if (opts.command === 'keep') return keep(opts);
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stopper.abort());
  const asOf = asOfMoment(opts.asOf);
  if (opts.command === 'sql') {
    await casa.writeSql(resolve(opts.out), options(opts, asOf));
    console.log(`Wrote ${opts.out}, up to ${isoTime(asOf)}. Load it with: psql -d <empty database> -f ${opts.out}`);
    return 0;
  }
  await casa[opts.command](connection, options(opts, asOf));
  console.log(`${opts.command === 'load' ? 'Loaded' : 'Refreshed'}: the data now run up to ${isoTime(asOf)}.`);
  return 0;
}

/** Runs on the PG variables, or on a saved server when there is one and PGHOST is not set. */
async function onServer(opts) {
  if (opts.all || opts.scheduled) return (await import('./cli/commands.mjs')).runCommand({ ...opts, command: opts.all ? 'refresh all' : 'refresh scheduled' });
  const direct = () => { if (opts.database) connection.database = opts.database; return main(opts); };
  if (opts.command === 'sql' || opts.command === 'keep') return direct();
  if (!opts.server && process.env.PGHOST && (process.env.PGPASSWORD || !process.stdin.isTTY)) return direct();
  const { session } = await import('./cli/commands.mjs');
  const { withConnection } = await import('./cli/session.mjs');
  return withConnection(session, session.server(opts.server), opts.database, (c) => { Object.assign(connection, c); return main(opts); });
}

if (process.argv.length === 2 && process.stdin.isTTY && process.stdout.isTTY && !process.env.CASA_NO_UI) {
  const { openUi } = await import('./cli/ui/app.mjs');
  const again = await openUi(version);
  if (again) (await import('node:child_process')).spawnSync(process.execPath, [process.argv[1]], { stdio: 'inherit' });
  process.exit(0);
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
if (opts.command === 'version') { console.log(`casa-alameda ${version}`); process.exit(0); }
try {
  const commands = Object.hasOwn(COMMANDS[opts.command], 'core') ? null : await import('./cli/commands.mjs');
  process.exitCode = commands ? await commands.runCommand(opts) : await onServer(opts);
} catch (error) { console.error(error.message); process.exitCode = 1; }
