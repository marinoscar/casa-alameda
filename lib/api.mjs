/**
 * Casa Alameda for programs. A connection is { host, port, user, password, database, sslmode };
 * what is missing comes from the PG* variables. Nothing here prints or ends the process.
 *
 * Options of all: `signal`, an AbortSignal. Of load, refresh and writeSql: `onProgress`, called with
 * { step, done, total }; the steps are simulate (months), write (bytes) and finish (keys and statistics).
 * What goes wrong for a known reason is a CasaError with a `code`.
 */
import { createWriteStream, existsSync, mkdtempSync, renameSync, rmSync, statSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { EDITIONS } from './catalog.mjs';
import { CHECKS } from './checks.mjs';
import { DAY, asOfMoment, isoTime, monthOf } from './dates.mjs';
import { ALL_TABLES } from './out.mjs';
import { CasaError, ask, send } from './psql.mjs';
import { KIT_VERSION } from './simulate.mjs';
import { sqlOf } from './sql.mjs';

export { CasaError, EDITIONS, KIT_VERSION, asOfMoment, isoTime };

/** What a database holds, or null when it is not Casa Alameda. Works for data of any version. */
export async function read(connection, { signal } = {}) {
  const [[there]] = await ask(connection, "SELECT to_regclass('sample_meta.data_info') IS NOT NULL", { signal });
  if (there !== 't') return null;
  const [row] = await ask(connection, "SELECT kit_version, seed, edition, extract(epoch FROM as_of)::bigint, pg_database_size(current_database()) FROM sample_meta.data_info WHERE kit = 'casa-alameda'", { signal });
  return row ? { kitVersion: Number(row[0]), seed: row[1], edition: row[2], asOf: Number(row[3]), bytes: Number(row[4]), current: Number(row[0]) === KIT_VERSION, newer: Number(row[0]) > KIT_VERSION } : null;
}
async function loaded(connection, options) {
  const info = await read(connection, options);
  if (!info) throw new CasaError('This database does not hold Casa Alameda. Use load, into an empty database.', 'NOT_CASA');
  if (!info.current) throw new CasaError(`The history was made by version ${info.kitVersion}; this is version ${KIT_VERSION}. ${info.newer ? 'Update this tool.' : 'Rebuild the database: casa-alameda rebuild --database <name>'}`, 'OTHER_VERSION');
  return info;
}

function simulateInto(folder, known, { seed, edition, asOf, signal, onProgress }) {
  return new Promise((done, fail) => {
    if (signal?.aborted) { fail(new CasaError('Stopped. Nothing was changed.', 'ABORTED')); return; }
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), { workerData: { folder, known, seed, edition, asOf } });
    const total = monthOf(Math.floor(asOf / DAY)) + 1;
    let months = 0;
    const stop = () => worker.terminate();
    signal?.addEventListener('abort', stop, { once: true });
    worker.on('message', () => { onProgress?.({ step: 'simulate', done: months, total }); months += 1; });
    worker.on('error', fail);
    worker.on('exit', (code) => {
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) fail(new CasaError('Stopped. Nothing was changed.', 'ABORTED'));
      else if (code) fail(new Error(`The simulator ended with code ${code}`));
      else done();
    });
  });
}
/** Makes the rows in a folder of its own and hands the SQL to `deliver`. */
async function make(mode, settings, deliver) {
  const folder = mkdtempSync(join(tmpdir(), 'casa-alameda-'));
  try {
    const pathOf = (name) => join(folder, `${name}.copy`);
    await simulateInto(folder, mode === 'refresh' ? Math.floor(settings.since / DAY) - 1 : null, settings);
    const total = ALL_TABLES.reduce((sum, t) => sum + (existsSync(pathOf(t.name)) ? statSync(pathOf(t.name)).size : 0), 0);
    let sent = 0;
    let shown = 0;
    settings.onProgress?.({ step: 'write', done: 0, total });
    const onSent = (size) => {
      sent += size;
      if (sent >= total) { if (shown < total) settings.onProgress?.({ step: 'finish', done: 0, total: 1 }); shown = total; } else if (sent - shown > total / 100) { shown = sent; settings.onProgress?.({ step: 'write', done: sent, total }); }
    };
    await deliver(sqlOf(mode, { ...settings, out: { pathOf } }), onSent);
    settings.onProgress?.({ step: 'finish', done: 1, total: 1 });
  } finally { rmSync(folder, { recursive: true, force: true, maxRetries: 3 }); }
}

/** Creates the data in an empty database. `reader`: a login that may read the business, not the answers. */
export async function load(connection, { edition = 'small', seed = 'alameda', reader = '', asOf = asOfMoment(''), signal, onProgress } = {}) {
  if (!Object.hasOwn(EDITIONS, edition)) throw new CasaError('The edition must be small or full.', 'EDITION');
  if (await read(connection, { signal })) throw new CasaError('This database already holds Casa Alameda. Use refresh.', 'ALREADY_LOADED');
  await make('load', { edition, seed, reader, asOf, signal, onProgress }, (pieces, onSent) => send(connection, pieces, { signal, onSent }));
  return { asOf, edition, seed };
}
/** Adds what happened since the last time. Days that are over do not change. */
export async function refresh(connection, { asOf = asOfMoment(''), signal, onProgress } = {}) {
  const { edition, seed, asOf: since } = await loaded(connection, { signal });
  if (asOf < since) throw new CasaError(`The data already run up to ${isoTime(since)}.`, 'NEWER');
  await make('refresh', { edition, seed, since, reader: '', asOf, signal, onProgress }, (pieces, onSent) => send(connection, pieces, { signal, onSent }));
  return { asOf, since, edition, seed };
}
/** { info, ageHours, ok, results: [{ title, wrong }] }; `wrong` is empty when all is well. `onResult` gets each at once. */
export async function check(connection, { maxAgeHours = 30, signal, onResult } = {}) {
  const info = await loaded(connection, { signal });
  const ageHours = (Date.now() / 1000 - info.asOf) / 3600;
  const results = [];
  const add = (title, wrong) => { results.push({ title, wrong }); onResult?.(results.at(-1), results.length, CHECKS.length + 1); };
  add(`The data are at most ${maxAgeHours} hours old`, ageHours > maxAgeHours ? `they are ${Math.floor(ageHours)} hours old; run refresh` : '');
  // Three at a time, told in their order
  const answers = [];
  const start = (i) => { if (i < CHECKS.length) { answers[i] = ask(connection, CHECKS[i][1], { signal }); answers[i].then(() => start(answers.length), () => {}); } };
  for (let i = 0; i < 3; i += 1) start(i);
  for (let i = 0; i < CHECKS.length; i += 1) { const wrong = Number((await answers[i])[0][0]); add(CHECKS[i][0], wrong ? `${wrong} wrong` : ''); }
  return { info, ageHours, ok: results.every((r) => !r.wrong), results };
}
/** What it holds: { asOf, edition, seed, bytes, tables: [{ name, rows }] }; the rows are estimates. */
export async function status(connection, { signal } = {}) {
  const info = await loaded(connection, { signal });
  const rows = await ask(connection, "SELECT n.nspname || '.' || c.relname, greatest(c.reltuples, 0)::bigint FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname !~ '^(pg_|information_schema|sample_meta|public)' ORDER BY 1", { signal });
  return { ...info, tables: rows.map(([name, count]) => ({ name, rows: Number(count) })) };
}
/** Writes a load as a file for psql. */
export async function writeSql(path, { edition = 'small', seed = 'alameda', reader = '', asOf = asOfMoment(''), signal, onProgress } = {}) {
  await make('load', { edition, seed, reader, asOf, signal, onProgress }, async (pieces, onSent) => {
    const temporary = `${path}.${process.pid}.tmp`;
    try {
      const stream = createWriteStream(temporary);
      await once(stream, 'open');
      for await (const piece of pieces) { if (!stream.write(piece)) await once(stream, 'drain'); onSent(piece.length); }
      stream.end();
      await once(stream, 'close');
      renameSync(temporary, path);
    } finally { rmSync(temporary, { force: true }); }
  });
  return { asOf, edition, seed };
}
