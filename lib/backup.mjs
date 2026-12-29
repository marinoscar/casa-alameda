// A copy of a database in a file, and back again into a new one.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { read } from './api.mjs';
import { FIX, versionOf } from './doctor.mjs';
import { CasaError, pour, run, send } from './psql.mjs';
import { createWith, greet, makePassword, mustPass } from './server.mjs';

const stamp = (date = new Date()) => { const p = (n) => String(n).padStart(2, '0'); return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`; };
/** The backups in a folder, newest first: [{ path, file, database, bytes, at }] */
export function backupsIn(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((f) => f.endsWith('.dump')).map((file) => { const path = join(folder, file); const s = statSync(path); return { path, file, database: file.match(/^(.*)-\d{4}-\d\d-\d\d-\d{6}\.dump$/)?.[1] ?? '', bytes: s.size, at: s.mtimeMs }; }).sort((a, b) => b.at - a.at);
}
async function mustHave(program, major, why) {
  const version = await versionOf(program);
  if (!version) throw new CasaError(`${program} was not found. To fix it: ${FIX.dump(major)}`, 'NO_CLIENT');
  if (version.major < major) throw new CasaError(`${program} ${version.text} is too old for ${why} (${major}). To fix it: ${FIX.dump(major)}`, 'OLD_CLIENT');
}
/** Reads a whole backup without a server; fails when a part of it is missing or damaged. */
const readBack = (path, signal) => run('pg_restore', ['--no-owner', '-f', '/dev/null', path], { signal });

/** Writes a backup of the database of `connection`: { path, bytes }. onStep: dump (bytes), verify. */
export async function backup(connection, { folder, path = join(folder, `${connection.database}-${stamp()}.dump`), signal, onStep } = {}) {
  const info = await read(connection, { signal });
  if (!info) throw new CasaError('This database does not hold Casa Alameda.', 'NOT_CASA');
  const { major } = await greet(connection, { signal });
  await mustHave('pg_dump', major, 'the server');
  await mustHave('pg_restore', major, 'the server');
  if (existsSync(path)) throw new CasaError(`${path} exists already.`, 'EXISTS');
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const partial = `${path}.${process.pid}.partial`;
  // A backup is about a tenth of the database; nobody knows before the end
  const watch = setInterval(() => { if (existsSync(partial)) onStep?.({ step: 'dump', done: Math.min(statSync(partial).size, info.bytes / 10), total: info.bytes / 10 }); }, 300);
  try {
    onStep?.({ step: 'dump', done: 0, total: 1 });
    await run('pg_dump', ['-w', '-Fc', '--no-owner', '--no-acl', '-f', partial], { connection, signal });
    clearInterval(watch);
    onStep?.({ step: 'verify' });
    await readBack(partial, signal);
    renameSync(partial, path);
  } finally { clearInterval(watch); rmSync(partial, { force: true }); }
  return { path, bytes: statSync(path).size };
}
const TEXT_PER_BYTE = 6;
async function* plain(pieces) {
  let head = true;
  for await (const piece of pieces) { yield head ? Buffer.from(piece.toString('latin1').replace(/^SET transaction_timeout = 0;$/m, ''), 'latin1') : piece; head = false; }
}
/** Brings a backup back into a new database with a login of its own. onStep: create, restore, login, check. */
export async function restore(connection, { path, database, password = makePassword(), signal, onStep } = {}) {
  if (!existsSync(path)) throw new CasaError(`${path} does not exist.`, 'NO_FILE');
  await readBack(path, signal).catch((error) => { throw ['ABORTED', 'NO_CLIENT'].includes(error.code) ? error : new CasaError(`${path} is not a whole backup: ${error.message.split('\n')[0]}`, 'DAMAGED'); });
  const list = await run('pg_restore', ['-l', path], { signal });
  if (!/TABLE DATA sample_meta data_info/.test(list)) throw new CasaError(`${path} is not a backup of Casa Alameda.`, 'NOT_CASA');
  return createWith(connection, { database, password, signal, onStep }, async (inside) => {
    // Through psql, not by pg_restore itself: a newer one sets things that an older server does not know
    const total = statSync(path).size * TEXT_PER_BYTE;
    let done = 0;
    let shown = 0;
    onStep?.({ step: 'restore', done, total });
    const onSent = (size) => { done += size; if (done - shown > total / 100) { shown = done; onStep?.({ step: 'restore', done: Math.min(done, total), total }); } };
    await send(inside, plain(pour('pg_restore', ['--no-owner', '--no-acl', '-f', '-', path], { signal })), { signal, onSent, flags: ['--single-transaction', '-o', '/dev/null'] });
    const info = await read(inside, { signal });
    return { asOf: info.asOf, edition: info.edition, seed: info.seed, kitVersion: info.kitVersion, verify: (c) => (info.current ? mustPass(c, { anyAge: true, signal, onResult: (r, done, total) => onStep?.({ step: 'check', done, total }) }) : undefined) };
  });
}
