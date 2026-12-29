// A database whose history is of another version of this kit gets a new one with the same name, and goes only on request.
import { asOfMoment, load, read } from './api.mjs';
import { CasaError, ask, send } from './psql.mjs';
import { grantsTo } from './sql.mjs';
import { dropDatabase, greet, markOf, mustPass, nameProblem } from './server.mjs';

/** The login that this tool made and that may connect to a database; empty when there is none. */
async function loginOf(connection, database) {
  const [row] = await ask(connection, `SELECT rolname FROM pg_roles WHERE shobj_description(oid, 'pg_authid') LIKE '${markOf('')}%' AND has_database_privilege(oid, '${database}', 'CONNECT') AND NOT rolsuper ORDER BY 1`);
  return row?.[0] ?? '';
}
/** A database cannot be renamed or dropped by who is connected to it. */
const outside = (connection, database) => (connection.database === database ? { ...connection, database: 'postgres' } : connection);
const others = async (connection, database) => ask(connection, `SELECT coalesce(nullif(usename::text, ''), '?'), coalesce(nullif(application_name, ''), 'a program'), count(*) FROM pg_stat_activity WHERE datname = '${database}' AND pid <> pg_backend_pid() GROUP BY 1, 2`);
/** The first free name of <name><end>, <name><end>2, … */
const freeName = async (connection, name) => { const all = new Set((await ask(connection, 'SELECT datname FROM pg_database')).map(([d]) => d)); for (let i = 1; ; i += 1) { const n = `${name}${i > 1 ? i : ''}`; if (!all.has(n)) return n; } };

/**
 * Builds a new database beside the old one, checks it and swaps the names. The old one stays, as
 * <name>_old. If anything fails, or someone stays connected, the old one stays in use and the new
 * one goes. `disconnect` ends the sessions of others. onStep: create, simulate, write, finish, check, swap.
 */
export async function rebuild(connection, { database, asOf, disconnect = false, waitSeconds = 20, signal, onStep } = {}) {
  connection = outside(connection, database);
  const wrong = nameProblem(database);
  if (wrong) throw new CasaError(wrong, 'NAME');
  const info = await read({ ...connection, database }, { signal });
  if (!info) throw new CasaError(`${database} does not hold Casa Alameda.`, 'NOT_CASA');
  if (info.newer) throw new CasaError(`${database} was made by a newer version of this tool. Run: casa-alameda update`, 'NEWER');
  if (!(await greet(connection, { signal })).mayCreateDatabases) throw new CasaError('This user may not create databases.', 'PERMISSION');
  const reader = await loginOf(connection, database);
  const fresh = await freeName(connection, `${database}_new`);
  const kept = await freeName(connection, `${database}_old`);
  const live = () => { if (signal?.aborted) throw new CasaError('Stopped. Nothing was changed.', 'ABORTED'); };
  let made = false;
  try {
    onStep?.({ step: 'create' });
    live();
    await send(connection, [`CREATE DATABASE ${fresh} TEMPLATE template0 ENCODING 'UTF8';\n`]);
    made = true;
    await send(connection, [`REVOKE ALL ON DATABASE ${fresh} FROM PUBLIC;\n${reader ? `GRANT CONNECT ON DATABASE ${fresh} TO ${reader};\n` : ''}COMMENT ON DATABASE ${fresh} IS 'Casa Alameda: an invented coffee company, made by casa-alameda';\n`]);
    live();
    const inside = { ...connection, database: fresh };
    await load(inside, { edition: info.edition, seed: info.seed, asOf: asOf ?? asOfMoment(''), signal, onProgress: onStep });
    if (reader) await send(inside, [grantsTo(reader)]);
    onStep?.({ step: 'check' });
    await mustPass(inside, { anyAge: asOf !== undefined, signal, onResult: (r, done, total) => onStep?.({ step: 'check', done, total }) });
    live();
    onStep?.({ step: 'swap' });
    // Both names in one transaction: there is always a database with the old name
    const swap = `BEGIN;\nALTER DATABASE ${database} RENAME TO ${kept};\nALTER DATABASE ${fresh} RENAME TO ${database};\nCOMMIT;\n`;
    for (const end = Date.now() + waitSeconds * 1000; ;) {
      if (disconnect) await ask(connection, `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${database}' AND pid <> pg_backend_pid()`);
      try { await send(connection, [swap]); break; } catch (error) {
        if (error.code !== 'IN_USE') throw error;
        live();
        if (Date.now() > end) { const who = (await others(connection, database)).map(([user, program, n]) => `${user} (${program}${n > 1 ? `, ${n} times` : ''})`).join(', '); throw new CasaError(`Someone is connected to ${database}, so it keeps its place: ${who || 'they just left'}. Close that program and try again, or add --disconnect.`, 'IN_USE'); }
      }
    }
    made = false;
    return { database, kept, reader, edition: info.edition };
  } catch (error) {
    if (made) try { await dropDatabase(connection, fresh); } catch (left) { throw new CasaError(`${error.message}\nThe new database ${fresh} could not be removed: ${left.message}`, 'LEFT_BEHIND'); }
    throw error;
  }
}

/** What goes when `database` is removed: { info, reader }. The login stays when it is not ours or is used elsewhere. */
export async function removal(connection, database, { signal } = {}) {
  const wrong = nameProblem(database);
  if (wrong) throw new CasaError(wrong, 'NAME');
  const info = await read({ ...connection, database }, { signal });
  if (!info) throw new CasaError(`${database} is not a Casa Alameda database. It was not touched.`, 'NOT_CASA');
  const reader = await loginOf(connection, database);
  return { info, reader };
}
/** Deletes a Casa Alameda database, and its login when this tool made it. `confirm` is the name, typed by a person. */
export async function remove(connection, { database, confirm, signal } = {}) {
  connection = outside(connection, database);
  const { info, reader } = await removal(connection, database, { signal });
  if (confirm !== database) throw new CasaError(`Type the name of the database, ${database}, to remove it. Nothing was changed.`, 'CONFIRM');
  if (signal?.aborted) throw new CasaError('Stopped. Nothing was changed.', 'ABORTED');
  await dropDatabase(connection, database);
  let gone = '';
  // PostgreSQL itself refuses while the login has something elsewhere, such as in <name>_old
  if (reader) gone = await send(connection, [`DROP ROLE ${reader};\n`]).then(() => reader, () => '');
  return { info, reader, loginRemoved: Boolean(gone) };
}
