// The way from the name of a server to a connection. Passwords that a person typed live here, in memory.
import { CasaError } from '../lib/psql.mjs';
import { greet } from '../lib/server.mjs';
import { findServer, readConfig, savedPassword } from './config.mjs';
import { openTunnel } from './tunnel.mjs';

/** The server of the PG* variables, for scripts and for people who saved none. */
export const VARIABLES = { name: 'PG variables', variables: true };

export class Session {
  #typed = new Map();
  #tunnels = new Map();
  /** A name, or nothing: then PGHOST wins, then the server used last, then the PG* variables. */
  server(name = '') {
    if (name) return findServer(name);
    const config = readConfig();
    if (process.env.PGHOST || !config.servers.length) return VARIABLES;
    return config.servers.find((s) => s.name === config.current) ?? config.servers[0];
  }
  setPassword(server, password) { this.#typed.set(server.name, password); }
  /** A connection to `database`, or to the one that the server starts with. */
  async open(server, database = '') {
    const password = this.#typed.get(server.name);
    if (server.variables) return { password, database: database || process.env.PGDATABASE || 'postgres' };
    const { host, port, user, sslmode, start = 'postgres' } = server;
    const connection = { host, port, user, sslmode: sslmode ?? 'prefer', password: password ?? savedPassword(server), database: database || start };
    if (!server.ssh) return connection;
    const key = `${server.ssh} ${host} ${port}`;
    if (!this.#tunnels.has(key) || (await this.#tunnels.get(key).catch(() => ({ closed: true }))).closed) this.#tunnels.set(key, openTunnel(server));
    return { ...connection, hostaddr: '127.0.0.1', port: (await this.#tunnels.get(key)).port }; // the name stays, so that a certificate can be checked
  }
  /** What `greet` says and how long it took; fails when the server cannot be reached. */
  async greet(server, options) {
    const connection = await this.open(server);
    const at = Date.now();
    return { ...await greet(connection, options), ms: Date.now() - at };
  }
}
/** A question in the terminal whose answer is not shown. */
export function askHidden(question) {
  const { stdin, stderr } = process;
  if (!stdin.isTTY) throw new CasaError('A password is needed. Set PGPASSWORD, or save it in ~/.pgpass.', 'PASSWORD');
  return new Promise((done, fail) => {
    let text = '';
    stderr.write(question);
    stdin.setRawMode(true).setEncoding('utf8').resume();
    const end = (result, error) => { stdin.off('data', key).setRawMode(false).pause(); stderr.write('\n'); if (error) fail(error); else done(result); };
    function key(data) {
      for (const c of data) {
        if (c === '\r' || c === '\n') { end(text); return; }
        if (c === '\u0003' || c === '\u0004') { end('', new CasaError('Stopped.', 'ABORTED')); return; }
        if (c === '\u007f' || c === '\b') text = [...text].slice(0, -1).join(''); else if (c >= ' ') text += c;
      }
    }
    stdin.on('data', key);
  });
}
/** Runs `work(connection)`; asks for the password once when the server wants one. */
export async function withConnection(session, server, database, work) {
  try { return await work(await session.open(server, database)); } catch (error) {
    if (error.code !== 'PASSWORD' || !process.stdin.isTTY) throw error;
    session.setPassword(server, await askHidden(`Password${server.user ? ` of ${server.user} on ${server.host}` : ''}: `));
    return work(await session.open(server, database));
  }
}
