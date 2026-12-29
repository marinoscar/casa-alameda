// Work on a server: which databases it has, and a new one with its login. It changes only
// what it creates itself; everything else on the server is looked at by name and mark.
import { createHash, createHmac, pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';
import { asOfMoment, check, load, read } from './api.mjs';
import { CasaError, ask, send } from './psql.mjs';
import { grantsTo } from './sql.mjs';

export const OLDEST_SERVER = 13;
export const readerOf = (database) => `${database}_reader`;
export const markOf = (database) => `Casa Alameda reader of ${database}`;
/** Why a new database cannot have this name; empty when it can. */
export function nameProblem(name) {
  if (!name) return 'Type a name.';
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) return 'Use small letters, digits and _, and start with a letter.';
  if (name.length > 50) return 'Use at most 50 characters.';
  if (name.startsWith('pg_')) return 'Names that start with pg_ belong to PostgreSQL.';
  return '';
}

/** { version, major, mayCreateDatabases, mayCreateLogins } */
export async function greet(connection, { signal } = {}) {
  const rows = await ask(connection, "SELECT split_part(current_setting('server_version'), ' ', 1), current_setting('server_version_num')::int / 10000, rolcreatedb OR rolsuper, rolcreaterole OR rolsuper FROM pg_roles WHERE rolname = current_user", { signal }).catch((error) => {
    if (error.code !== 'NO_DATABASE' || !/does not exist/.test(error.message)) throw error;
    throw new CasaError(`The server has no database ${connection.database ? `"${connection.database}"` : 'with that name'} to sign in to. Use one that exists already, usually postgres.\nThe new database is not made here: you name it when you deploy.`, 'NO_DATABASE');
  });
  const [[version, major, databases, logins]] = rows;
  return { version, major: Number(major), mayCreateDatabases: databases === 't', mayCreateLogins: logins === 't' };
}
/** Every database: [{ name, info }]. `info` is what `read` says, null for others, undefined when it could not be looked into. */
export async function survey(connection, { signal } = {}) {
  const rows = await ask(connection, "SELECT datname, datallowconn AND has_database_privilege(datname, 'CONNECT') FROM pg_database WHERE NOT datistemplate ORDER BY datname", { signal });
  const found = rows.map(([name, open]) => ({ name, open: open === 't' }));
  const queue = found.filter((d) => d.open);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let d = queue.shift(); d; d = queue.shift()) try { d.info = await read({ ...connection, database: d.name }, { signal }); } catch (error) { if (error.code === 'ABORTED') throw error; }
  }));
  return found.map(({ name, info }) => ({ name, info }));
}
/** Only the Casa Alameda databases: [{ name, info }] */
export const ours = async (connection, options) => (await survey(connection, options)).filter((d) => d.info);
/** Why `name` is taken on this server; empty when it is free. */
export function takenBy(name, databases, logins = []) {
  const there = databases.find((d) => d.name === name);
  if (there?.info) return `${name} already holds Casa Alameda. Refresh it instead, or choose another name.`;
  if (there) return `${name} exists and is not a Casa Alameda database. It will not be touched.`;
  if (logins.includes(readerOf(name))) return `The login ${readerOf(name)} exists already. Choose another name.`;
  return '';
}
export const logins = async (connection, options) => (await ask(connection, 'SELECT rolname FROM pg_roles', options)).map(([name]) => name);

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const makePassword = () => Array.from({ length: 24 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
function strong(password) {
  if (!/^[\x21-\x7e]{12,128}$/.test(password)) throw new CasaError('The password of the login needs 12 to 128 letters, digits and signs, without spaces or accents.', 'WEAK_PASSWORD');
}
/** What PostgreSQL keeps in place of a password (RFC 5803). Sent like this, the password is in no log of the server. */
export function verifierOf(password, salt = randomBytes(16)) {
  const salted = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const sign = (text) => createHmac('sha256', salted).update(text).digest();
  return `SCRAM-SHA-256$4096:${salt.toString('base64')}$${createHash('sha256').update(sign('Client Key')).digest('base64')}:${sign('Server Key').toString('base64')}`;
}
const createReader = (database, password) => `BEGIN;
CREATE ROLE ${readerOf(database)} LOGIN PASSWORD '${verifierOf(password)}';
ALTER ROLE ${readerOf(database)} SET default_transaction_read_only = on;
COMMENT ON ROLE ${readerOf(database)} IS '${markOf(database)}';
GRANT CONNECT ON DATABASE ${database} TO ${readerOf(database)};
${grantsTo(readerOf(database))}COMMIT;
`;
export const dropDatabase = (connection, name) => send(connection, [`DROP DATABASE IF EXISTS ${name} WITH (FORCE);\n`]);

/**
 * Runs `fill` for a new database and gives it its login. Whatever fails or is stopped,
 * the database and the login of this run are removed again, and nothing else is.
 * `connection` goes to any database of the server. onStep({ step, … }).
 */
export async function createWith(connection, { database, password, signal, onStep }, fill) {
  const wrong = nameProblem(database);
  if (wrong) throw new CasaError(wrong, 'NAME');
  strong(password);
  const hello = await greet(connection, { signal });
  if (hello.major < OLDEST_SERVER) throw new CasaError(`The server has PostgreSQL ${hello.version}. Version ${OLDEST_SERVER} or later is needed.`, 'OLD_SERVER');
  if (!hello.mayCreateDatabases || !hello.mayCreateLogins) throw new CasaError(`This user may not create ${hello.mayCreateDatabases ? 'logins' : 'databases'}. An administrator can allow it: ALTER ROLE <user> CREATEDB CREATEROLE;`, 'PERMISSION');
  const taken = takenBy(database, await survey(connection, { signal }), await logins(connection, { signal }));
  if (taken) throw new CasaError(taken, 'TAKEN');
  const inside = { ...connection, database };
  const live = () => { if (signal?.aborted) throw new CasaError('Stopped. Nothing was changed.', 'ABORTED'); };
  let madeDatabase = false;
  let madeLogin = false;
  try {
    // These two are not stopped half way: then nobody knew whether they had happened
    onStep?.({ step: 'create' });
    await send(connection, [`CREATE DATABASE ${database} TEMPLATE template0 ENCODING 'UTF8';\n`]);
    madeDatabase = true;
    await send(connection, [`REVOKE ALL ON DATABASE ${database} FROM PUBLIC;\nCOMMENT ON DATABASE ${database} IS 'Casa Alameda: an invented coffee company, made by casa-alameda';\n`]);
    live();
    const result = await fill(inside);
    live();
    onStep?.({ step: 'login' });
    await send(inside, [createReader(database, password)]);
    madeLogin = true;
    live();
    onStep?.({ step: 'check' });
    await result.verify?.(inside);
    return { ...result, database, reader: readerOf(database), password };
  } catch (error) {
    try {
      if (madeDatabase) await dropDatabase(connection, database);
      if (madeLogin) await send(connection, [`DROP ROLE ${readerOf(database)};\n`]);
    } catch (left) { throw new CasaError(`${error.message}\nWhat this run made could not be removed: ${left.message}\nRemove the database ${database}${madeLogin ? ` and the login ${readerOf(database)}` : ''} yourself.`, 'LEFT_BEHIND'); }
    throw error;
  }
}
/** Throws when a check does not pass. Old data are fine when they were asked for. */
export async function mustPass(connection, { anyAge, signal, onResult } = {}) {
  const { results } = await check(connection, { signal, onResult, ...(anyAge && { maxAgeHours: Infinity }) });
  const failed = results.filter((r) => r.wrong);
  if (failed.length) throw new CasaError(`A check did not pass: ${failed.map((r) => `${r.title}: ${r.wrong}`).join('; ')}`, 'CHECK');
  return results.length;
}
/** A new database with the data, its login and all checks passed: { database, reader, password, asOf, edition, seed }. */
export function deploy(connection, { database, password = makePassword(), edition = 'small', seed = 'alameda', asOf, signal, onStep } = {}) {
  return createWith(connection, { database, password, signal, onStep }, async (inside) => {
    const made = await load(inside, { edition, seed, asOf: asOf ?? asOfMoment(''), signal, onProgress: onStep });
    return { ...made, verify: (c) => mustPass(c, { anyAge: asOf !== undefined, signal, onResult: (r, done, total) => onStep?.({ step: 'check', done, total }) }) };
  });
}
