// The commands beyond the simulator's own. Each has a screen that does the same.
import { asOfMoment, isoTime } from '../lib/api.mjs';
import { doctor } from '../lib/doctor.mjs';
import { CasaError } from '../lib/psql.mjs';
import { deploy, makePassword, nameProblem, readerOf } from '../lib/server.mjs';
import { readConfig, removeServer, savePassword, saveServer, useServer } from './config.mjs';
import { createInterface } from 'node:readline/promises';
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
/** The doctor for a saved server, or for the PG variables. A tunnel that does not open is a finding too. */
export async function examine(server, options) {
  const serverName = server.variables ? process.env.PGHOST ?? 'PostgreSQL' : server.name;
  try { return await doctor({ ...options, serverName, connection: await session.open(server) }); } catch (error) {
    if (error.code !== 'SSH') throw error;
    return doctor({ ...options, more: [{ group: serverName, mark: 'bad', name: 'Connection', text: error.message, fix: 'make ssh work first, with a key and without a question' }] });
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
