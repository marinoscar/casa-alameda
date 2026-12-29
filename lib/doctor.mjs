// Is everything there that the tool needs? Every problem comes with its fix.
import { statfs } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { check } from './api.mjs';
import { run } from './psql.mjs';
import { OLDEST_SERVER, greet, ours } from './server.mjs';

export const NEEDED_GB = 3; // of temporary files, for a load of the full edition
const client = (major) => (process.platform === 'darwin' ? `brew install postgresql@${major}, then add its bin folder to your PATH` : `install postgresql-client-${major} (Debian and Ubuntu: from apt.postgresql.org)`);
export const FIX = {
  node: 'install Node 22 or later: https://nodejs.org',
  psql: process.platform === 'darwin' ? 'brew install libpq && brew link --force libpq' : 'sudo apt install postgresql-client, or the package of your system',
  dump: client,
};
/** The version of a client program: { text, major }, or null when it is not there. */
export async function versionOf(program) {
  try { const text = (await run(program, ['--version'])).match(/\d+(\.\d+)*/)[0]; return { text, major: parseInt(text, 10) }; } catch { return null; }
}
export const daysOrHours = (hours) => (hours < 1 ? 'less than an hour' : hours < 48 ? `${Math.floor(hours)} hour${hours < 2 ? '' : 's'}` : `${Math.floor(hours / 24)} days`);
/** More than a day and a morning: a daily refresh did not happen. */
export const isBehind = (info) => ageOf(info) > 30;
export const ageOf = (info) => (Date.now() / 1000 - info.asOf) / 3600;

/**
 * Looks at this computer and, with a connection, at the server. onRow({ group, mark, name, text, fix })
 * gets each finding at once; mark is ok, warn or bad. Gives { ok, rows }.
 */
export async function doctor({ connection, serverName = 'Server', signal, onRow, more = [], neededGb = NEEDED_GB } = {}) {
  const rows = [];
  const add = (group, mark, name, text, fix = '') => { rows.push({ group, mark, name, text, fix }); onRow?.(rows.at(-1)); };
  const here = 'This computer';
  add(here, Number(process.versions.node.split('.')[0]) >= 22 ? 'ok' : 'bad', 'Node', `${process.versions.node}, needs 22 or later`, FIX.node);
  const [psql, dump, disk] = await Promise.all([versionOf('psql'), versionOf('pg_dump'), statfs(tmpdir())]);
  add(here, psql ? 'ok' : 'bad', 'PostgreSQL client', psql ? `psql ${psql.text}` : 'psql was not found', FIX.psql);
  const free = (disk.bavail * disk.bsize) / 1e9;
  add(here, free >= neededGb ? 'ok' : 'warn', 'Disk space', `${Math.floor(free)} GB free, a full load needs ${neededGb} GB for a while`, `free some space in ${tmpdir()}`);
  for (const row of more) add(row.group ?? here, row.mark, row.name, row.text, row.fix);

  let hello;
  let connected;
  if (connection && psql) {
    const at = Date.now();
    try { hello = await greet(connection, { signal }); connected = ['ok', `PostgreSQL ${hello.version}, answers in ${Date.now() - at} ms`]; } catch (error) {
      if (error.code === 'ABORTED') throw error;
      connected = ['bad', error.message.split('\n')[0], error.code === 'PASSWORD' ? 'check the password' : error.code === 'NO_DATABASE' ? 'add the server again, with postgres as the sign-in database' : 'check the address, the port and the firewall; a server that only takes local connections needs an SSH tunnel'];
    }
  }
  if (!dump) add(here, 'warn', 'Backups', 'pg_dump was not found', FIX.dump(hello?.major ?? 17));
  else if (hello && dump.major < hello.major) add(here, 'warn', 'Backups', `pg_dump ${dump.major} is older than the server (${hello.major})`, FIX.dump(hello.major));
  else add(here, 'ok', 'Backups', `pg_dump ${dump.text}`);
  if (connected) add(serverName, connected[0], 'Connection', connected[1], connected[2]);
  if (!hello) return { ok: rows.every((r) => r.mark === 'ok'), rows };

  if (hello.major < OLDEST_SERVER) add(serverName, 'bad', 'Version', `PostgreSQL ${hello.version} is too old`, `use version ${OLDEST_SERVER} or later`);
  const rights = hello.mayCreateDatabases && hello.mayCreateLogins;
  add(serverName, rights ? 'ok' : 'warn', 'Your rights', rights ? 'may create databases and logins' : `may not create ${[!hello.mayCreateDatabases && 'databases', !hello.mayCreateLogins && 'logins'].filter(Boolean).join(' or ')}`, 'an administrator runs: ALTER ROLE <user> CREATEDB CREATEROLE;');
  for (const { name, info } of await ours(connection, { signal })) {
    if (!info.current) { add(serverName, 'warn', name, `made by version ${info.kitVersion} of the history`, info.newer ? 'casa-alameda update' : `casa-alameda rebuild --database ${name}`); continue; }
    let results;
    try { ({ results } = await check({ ...connection, database: name }, { signal, maxAgeHours: Infinity })); } catch (error) {
      if (error.code === 'ABORTED') throw error;
      if (error.code !== 'NO_DATABASE') add(serverName, 'bad', name, `could not be checked: ${error.message.split('\n')[0]}`, `sign in as the owner of ${name}`);
      continue; // one that was removed a moment ago is no finding
    }
    const failed = results.filter((r) => r.wrong);
    if (failed.length) add(serverName, 'bad', name, `${failed.length} of ${results.length} checks fail: ${failed[0].title}`, `if you changed data yourself, this can be right. Else deploy a new one and remove ${name}`);
    else if (isBehind(info)) add(serverName, 'warn', name, `${daysOrHours(ageOf(info))} behind`, `casa-alameda refresh --database ${name}`);
    else add(serverName, 'ok', name, `current, all ${results.length} checks pass`);
  }
  return { ok: rows.every((r) => r.mark === 'ok'), rows };
}
