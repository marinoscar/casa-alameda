// The way to PostgreSQL: its own client programs. A connection is { host, port, user, password,
// database, sslmode }; what is missing comes from the PG* variables, as psql does by itself.
// A password goes through the environment and SQL through the input, never through the arguments.
import { spawn } from 'node:child_process';

/** An error for a person to read. `code` is for programs. */
export class CasaError extends Error {
  constructor(message, code = 'FAILED') { super(message); this.name = 'CasaError'; this.code = code; }
}
const NAMES = { host: 'PGHOST', hostaddr: 'PGHOSTADDR', port: 'PGPORT', user: 'PGUSER', password: 'PGPASSWORD', database: 'PGDATABASE', sslmode: 'PGSSLMODE' };
export const envOf = (connection = {}) => ({ PGCONNECT_TIMEOUT: '10', PGAPPNAME: 'casa-alameda', ...process.env, ...Object.fromEntries(Object.entries(NAMES).filter(([k]) => connection[k]).map(([k, name]) => [name, String(connection[k])])) });
const stopped = () => new CasaError('Stopped. Nothing was changed.', 'ABORTED');

function meaning(program, stderr) {
  const text = stderr.trim().replace(/^(psql|pg_dump|pg_restore)(:<stdin>:\d+)?: (error: )?/gm, '').replace(/^ERROR: +/gm, '');
  if (/no password supplied|password authentication failed/.test(text)) return new CasaError(text, 'PASSWORD');
  if (/could not translate host|connection refused|timeout expired|could not connect|no such file or directory\n.*socket|server closed the connection|network is unreachable|no route to host/i.test(text)) return new CasaError(text, 'UNREACHABLE');
  if (/^(FATAL: +)?database ".*" does not exist|FATAL: +database/m.test(text)) return new CasaError(text, 'NO_DATABASE');
  if (/permission denied/.test(text)) return new CasaError(text, 'PERMISSION');
  if (/is being accessed by other users/.test(text)) return new CasaError(text, 'IN_USE');
  return new CasaError(text || `${program} failed`);
}

/** Runs a client program. `input` is text or pieces of it; the answer is what it wrote. */
export async function run(program, args, { connection, input, signal, onSent } = {}) {
  if (signal?.aborted) throw stopped();
  const child = spawn(program, args, { env: envOf(connection), stdio: ['pipe', 'pipe', 'pipe'] });
  const out = [];
  let stderr = '';
  let over = false;
  child.stdout.on('data', (d) => out.push(d));
  child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-8000); });
  child.stdin.on('error', () => {}); // it ended early: `ended` says why
  const stop = () => child.kill('SIGTERM');
  signal?.addEventListener('abort', stop, { once: true });
  const ended = new Promise((done, fail) => {
    child.on('error', (error) => { over = true; fail(error.code === 'ENOENT' ? new CasaError(`${program} was not found. Install the PostgreSQL client.`, 'NO_CLIENT') : error); });
    child.on('close', (code) => { over = true; if (signal?.aborted) fail(stopped()); else if (code === 0) done(Buffer.concat(out).toString()); else fail(meaning(program, stderr)); });
  });
  const send = async () => {
    for await (const piece of typeof input === 'string' ? [input] : input ?? []) {
      if (over) return;
      if (!child.stdin.write(piece)) await Promise.race([new Promise((ready) => child.stdin.once('drain', ready)), ended]);
      onSent?.(piece.length);
    }
    child.stdin.end();
  };
  try { return (await Promise.all([ended, send().catch((error) => { child.kill('SIGTERM'); throw error; })]))[0]; } finally { signal?.removeEventListener('abort', stop); }
}

/** What a client program writes, piece by piece, for the input of another. */
export async function* pour(program, args, { signal } = {}) {
  const child = spawn(program, args, { env: envOf(), stdio: ['ignore', 'pipe', 'pipe'], signal });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-8000); });
  const ended = new Promise((done) => { child.on('error', done); child.on('close', (code) => done(code ? meaning(program, stderr) : null)); });
  yield* child.stdout;
  const error = await ended;
  if (error) throw signal?.aborted ? stopped() : error;
}
const PSQL = ['-X', '-q', '-w', '-v', 'ON_ERROR_STOP=1'];
/** The rows of a query, each a list of texts. */
export async function ask(connection, sql, { signal } = {}) {
  const text = await run('psql', [...PSQL, '-At', '-F', '\t', '-f', '-'], { connection, signal, input: `${sql};\n` });
  return text.split('\n').filter(Boolean).map((line) => line.split('\t'));
}
export const send = (connection, pieces, { flags = [], ...options } = {}) => run('psql', [...PSQL, ...flags, '-f', '-'], { ...options, connection, input: pieces });
