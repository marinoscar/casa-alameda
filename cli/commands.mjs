// The commands beyond the simulator's own. Each has a screen that does the same.
import { asOfMoment, isoTime, read, refresh } from '../lib/api.mjs';
import { ageOf, daysOrHours, doctor, isBehind } from '../lib/doctor.mjs';
import { backup, restore } from '../lib/backup.mjs';
import { rebuild, removal, remove } from '../lib/rebuild.mjs';
import { CasaError } from '../lib/psql.mjs';
import { deploy, makePassword, nameProblem, ours, readerOf } from '../lib/server.mjs';
import { backupFolder, openTraffic, readConfig, removeServer, savePassword, saveServer, useServer } from './config.mjs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { clearSchedule, dockerSteps, noteRun, scheduleOf, schedules, setSchedule } from './schedule.mjs';
import { installNewest, installed, newest, runInstalled, thisVersion } from './update.mjs';
import { Session, askHidden, withConnection } from './session.mjs';

export const session = new Session();
/** Ctrl-c stops the work, which then cleans up after itself. */
export function stopOnSignal() {
  const stopper = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(name, () => stopper.abort());
  return stopper.signal;
}
const STEPS = { create: 'Creating the database', simulate: 'Simulating', write: 'Loading', finish: 'Finishing', login: 'Creating the login', check: 'Checking the figures' };
/** One line per step on stderr. */
export function tellSteps(names = STEPS) {
  let last = '';
  return ({ step }) => { if (step !== last && names[step]) process.stderr.write(`${names[step]}\n`); last = step; };
}
export async function agree(question, yes) {
  if (yes) return;
  if (!process.stdin.isTTY) throw new CasaError('Add --yes to go on without a question.', 'CONFIRM');
  const lines = createInterface({ input: process.stdin, output: process.stderr });
  try { if (!/^y(es)?$/i.test((await lines.question(`${question} [y/N] `)).trim())) throw new CasaError('Nothing was changed.', 'CONFIRM'); } finally { lines.close(); }
}
/** The password of a new login: given in CASA_READER_PASSWORD, or made and shown once, to a person. */
export function readerPassword() {
  if (process.env.CASA_READER_PASSWORD) return { password: process.env.CASA_READER_PASSWORD, shown: false };
  if (!process.stdout.isTTY) throw new CasaError('Set CASA_READER_PASSWORD for the read-only login. The tool shows a password it made only in a terminal.', 'PASSWORD_NEEDED');
  return { password: makePassword(), shown: true };
}
export const tellLogin = (made, shown) => console.log(`Read-only login: ${made.reader}${shown ? `\nIts password, shown only now: ${made.password}` : ''}`);
export const sizeOf = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);
/** One line about a database. */
export function tellOf(server, { name, info }) {
  const s = server.variables ? undefined : scheduleOf(server.name, name);
  const plan = !s ? 'by hand' : s.last && !s.last.ok ? `the refresh of ${s.at} failed` : `daily at ${s.at}`;
  return `${info.edition} · ${sizeOf(info.bytes)} · ${info.current ? `${daysOrHours(ageOf(info))} old` : info.newer ? 'needs a newer version of this tool' : 'needs a rebuild'} · ${plan}`;
}
export const needsCare = ({ info }) => !info.current || isBehind(info);
/** Scheduled refreshes whose last run failed. */
export const failedRuns = (server) => schedules().filter((s) => s.server === server.name && s.last && !s.last.ok);
/** A schedule runs without a person, so it must work without what they typed here. */
export async function planRefresh(server, database, at, signal) {
  if (server.variables) throw new CasaError('Save the server first: casa-alameda server add', 'NO_SERVER');
  const alone = new Session();
  try {
    if (!await read(await alone.open(server, database), { signal })) throw new CasaError(`${database} does not hold Casa Alameda.`, 'NOT_CASA');
  } catch (error) { throw error.code === 'PASSWORD' ? new CasaError(`The refresh runs without you, so the password of ${server.name} must be saved. Add the server again and keep the password.`, 'PASSWORD_NEEDED') : error; }
  return setSchedule(server.name, database, at);
}
/** The doctor for a saved server, or for the PG variables. A tunnel that does not open is a finding too. */
export async function examine(server, options) {
  const serverName = server.variables ? process.env.PGHOST ?? 'PostgreSQL' : server.name;
  const more = failedRuns(server).map((s) => ({ mark: 'warn', name: 'Daily refresh', text: `${s.database} failed on ${s.last.at.slice(0, 10)}: ${s.last.message}`, fix: `casa-alameda refresh --server ${s.server} --database ${s.database}` }));
  try { return await doctor({ ...options, more, serverName, connection: await session.open(server) }); } catch (error) {
    if (error.code !== 'SSH') throw error;
    return doctor({ ...options, more: [...more, { group: serverName, mark: 'bad', name: 'Connection', text: error.message, fix: 'make ssh work first, with a key and without a question' }] });
  }
}
const RUN = {
  async deploy(o) {
    const wrong = nameProblem(o.database);
    if (wrong) throw new CasaError(wrong, 'NAME');
    const { password, shown } = readerPassword();
    const server = session.server(o.server);
    const signal = stopOnSignal();
    const made = await withConnection(session, server, '', async (connection) => {
      const hello = await session.greet(server, { signal });
      await agree(`Create the database ${o.database} (${o.edition} edition) and the login ${readerOf(o.database)} on ${server.variables ? connection.host ?? process.env.PGHOST ?? 'this computer' : server.name}, PostgreSQL ${hello.version}?`, o.yes);
      return deploy(connection, { database: o.database, password, edition: o.edition, seed: o.seed, ...(o.asOf && { asOf: asOfMoment(o.asOf) }), signal, onStep: tellSteps() });
    });
    console.log(`Done. ${o.database} runs up to ${isoTime(made.asOf)}, and all checks pass.`);
    tellLogin(made, shown);
  },
  async list(o) {
    const server = session.server(o.server);
    const found = await withConnection(session, server, '', (c) => ours(c, { signal: stopOnSignal() }));
    if (!found.length) console.log('No Casa Alameda databases here yet. Create one: casa-alameda deploy --database <name>');
    for (const d of found) console.log(`${needsCare(d) ? '!' : '✓'} ${d.name.padEnd(24)} ${tellOf(server, d)}`);
  },
  async 'refresh all'(o) {
    const server = session.server(o.server);
    const signal = stopOnSignal();
    let failed = 0;
    await withConnection(session, server, '', async (c) => {
      for (const { name } of await ours(c, { signal })) {
        try { console.log(`${name}: the data now run up to ${isoTime((await refresh({ ...c, database: name }, { signal, ...(o.asOf && { asOf: asOfMoment(o.asOf) }) })).asOf)}.`); } catch (error) { if (error.code === 'ABORTED') throw error; failed += 1; console.error(`${name}: ${error.message}`); }
      }
    });
    return failed ? 1 : 0;
  },
  /** The run of a schedule: nobody is there, so it leaves a note. */
  async 'refresh scheduled'(o) {
    try {
      const { asOf } = await refresh(await session.open(session.server(o.server), o.database), { signal: stopOnSignal() });
      noteRun(o.server, o.database, true, `up to ${isoTime(asOf)}`);
    } catch (error) { noteRun(o.server, o.database, false, error.message.split('\n')[0]); throw error; }
  },
  async schedule(o) {
    const server = session.server(o.server);
    if (o.off) { console.log(await clearSchedule(server.name, o.database) ? `${o.database} is no longer refreshed from this computer.` : `${o.database} had no schedule here.`); return 0; }
    if (o.docker) { console.log(dockerSteps(server, o.database, await withConnection(session, server, o.database, (c) => read(c)))); return 0; }
    if (!o.daily) { const s = scheduleOf(server.name, o.database); console.log(s ? `${o.database} is refreshed daily at ${s.at}, by ${s.way}. Last run: ${s.last ? `${s.last.at.slice(0, 16)}Z, ${s.last.ok ? 'done' : `failed: ${s.last.message}`}` : 'none yet'}` : `${o.database} is refreshed by hand.`); return 0; }
    const s = await planRefresh(server, o.database, o.daily);
    console.log(`${o.database} will be refreshed daily at ${s.at}, by ${s.way}.${s.way === 'cron' ? ' Cron skips a run while this computer is off.' : ' A missed run happens when this computer is on again.'}`);
    return 0;
  },
  async backup(o) {
    const signal = stopOnSignal();
    const made = await withConnection(session, session.server(o.server), o.database, (c) => backup(c, { folder: backupFolder(), ...(o.out && { path: resolve(o.out) }), signal, onStep: tellSteps({ dump: 'Writing the file', verify: 'Reading it back' }) }));
    console.log(`Done. ${sizeOf(made.bytes)} in ${made.path}`);
  },
  async restore(o) {
    const { password, shown } = readerPassword();
    const signal = stopOnSignal();
    const made = await withConnection(session, session.server(o.server), '', (c) => restore(c, { path: resolve(o.file), database: o.database, password, signal, onStep: tellSteps({ ...STEPS, restore: 'Loading the file' }) }));
    console.log(`Done. ${o.database} holds the data up to ${isoTime(made.asOf)}.`);
    tellLogin(made, shown);
  },
  async rebuild(o) {
    if (!o.database === !o.all) throw new CasaError('Add --database <name> or --all.', 'USAGE');
    const server = session.server(o.server);
    const signal = stopOnSignal();
    const names = o.all ? (await withConnection(session, server, '', (c) => ours(c, { signal }))).filter((d) => !d.info.current && !d.info.newer).map((d) => d.name) : [o.database];
    if (!names.length) { console.log('Every database is of this version. Nothing to do.'); return 0; }
    await agree(`Rebuild ${names.join(', ')}? What you changed yourself stays only in the old database, which is kept as <name>_old.`, o.yes);
    let failed = 0;
    for (const database of names) {
      try {
        const made = await withConnection(session, server, '', (c) => rebuild(c, { database, disconnect: o.disconnect, signal, onStep: tellSteps({ ...STEPS, swap: 'Swapping the names' }) }));
        console.log(`Done. ${database} is new. The old one is ${made.kept}; remove it when you are happy: casa-alameda remove --database ${made.kept}`);
      } catch (error) { if (error.code === 'ABORTED' || names.length === 1) throw error; failed += 1; console.error(`${database}: ${error.message}`); }
    }
    return failed ? 1 : 0;
  },
  async remove(o) {
    const server = session.server(o.server);
    const signal = stopOnSignal();
    await withConnection(session, server, '', async (c) => {
      const { info, reader } = await removal(c, o.database, { signal });
      let { confirm } = o;
      if (confirm === undefined && process.stdin.isTTY) {
        const lines = createInterface({ input: process.stdin, output: process.stderr });
        try { confirm = (await lines.question(`This deletes ${o.database} (${info.edition} edition, ${sizeOf(info.bytes)})${reader ? ' and its login' : ''} for good.\nType its name to go on: `)).trim(); } finally { lines.close(); }
      }
      const gone = await remove(c, { database: o.database, confirm, signal });
      if (!server.variables) await clearSchedule(server.name, o.database);
      console.log(`Removed ${o.database}${gone.loginRemoved ? ` and the login ${gone.reader}` : gone.reader ? `. The login ${gone.reader} stays, because another database uses it` : ''}.`);
    });
  },
  async update(o) {
    const next = await newest();
    if (!installed()) { console.log(`You have ${thisVersion}; the newest is ${next.version}. This copy did not come from the installer, so update it the way you got it, such as git pull.`); return 0; }
    if (next.newer) { await installNewest(); console.log(`Updated: ${thisVersion} -> ${next.version}`); } else console.log(`${thisVersion} is the newest version.`);
    const rest = [...(o.server ? ['--server', o.server] : []), ...(o.disconnect ? ['--disconnect'] : []), ...(o.yes ? ['--yes'] : [])];
    if (o.rebuild) return runInstalled(['rebuild', '--all', ...rest]);
    if (next.otherHistory) console.log('This version changes the history of the company. Your databases work as before, and need a rebuild before the next refresh: casa-alameda rebuild --all');
    return 0;
  },
  async doctor(o) {
    let group = '';
    const show = (r) => {
      if (r.group !== group) console.log(`${group ? '\n' : ''}${r.group}`);
      group = r.group;
      console.log(`  ${{ ok: '✓', warn: '!', bad: '✗' }[r.mark]} ${r.name.padEnd(20)} ${r.text}${r.mark === 'ok' ? '' : `\n    to fix: ${r.fix}`}`);
    };
    const { ok } = await examine(session.server(o.server), { signal: stopOnSignal(), onRow: show });
    console.log(ok ? '\nAll is well.' : '\nSomething needs a fix.');
    return ok ? 0 : 1;
  },
  async 'server add'(o) {
    const server = { name: o.name, host: o.host, port: o.port, user: o.user, start: o.startDatabase, sslmode: o.encryption, ssh: o.ssh };
    const open = openTraffic(server);
    if (open) console.error(`Warning: ${open} Better: --encryption prefer, or require.`);
    if (o.savePassword) session.setPassword(server, process.env.PGPASSWORD || await askHidden(`Password of ${o.user} on ${o.host}: `));
    const hello = await withConnection(session, server, '', () => session.greet(server));
    if (o.savePassword) savePassword(server, (await session.open(server)).password);
    saveServer(server);
    console.log(`Saved ${o.name}: PostgreSQL ${hello.version}, answers in ${hello.ms} ms.${o.savePassword ? ' The password is in your PostgreSQL password file.' : ''}`);
  },
  'server list'() {
    const { servers, current } = readConfig();
    if (!servers.length) console.log('No servers yet. Add one: casa-alameda server add <name> --host <address> --user <user>');
    for (const s of servers) console.log(`${s.name === current ? '*' : ' '} ${s.name.padEnd(20)} ${s.user}@${s.host}:${s.port ?? 5432}${s.ssh ? ` through ${s.ssh}` : ''}`);
  },
  'server use'(o) { useServer(o.name); console.log(`Now using ${o.name}.`); },
  'server remove'(o) { removeServer(o.name); console.log(`Forgot ${o.name}. Its databases are still there.`); },
};
export const has = (command) => Object.hasOwn(RUN, command);
export const runCommand = async (opts) => (await RUN[opts.command](opts)) ?? 0;
