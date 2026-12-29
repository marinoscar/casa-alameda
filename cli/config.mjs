// What the tool remembers: the servers, in ~/.casa-alameda/config.json. Never a password:
// those are in PostgreSQL's own password file, and only when the person asked for that.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { CasaError } from '../lib/psql.mjs';

export const homeFolder = () => process.env.CASA_HOME || join(homedir(), '.casa-alameda');
export const backupFolder = () => process.env.CASA_BACKUPS || join(homedir(), 'casa-alameda', 'backups');
const configPath = () => join(homeFolder(), 'config.json');
/** Written whole or not at all, and for this person only. */
export function writePrivate(path, text) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, text, { mode: 0o600 });
  renameSync(temporary, path);
}
export function readConfig() {
  if (!existsSync(configPath())) return { servers: [], current: '' };
  let c;
  try { c = JSON.parse(readFileSync(configPath(), 'utf8')); } catch { throw new CasaError(`${configPath()} cannot be read. Repair it or delete it.`, 'CONFIG'); }
  return { servers: [], current: '', ...c };
}
const FIELDS = ['name', 'host', 'port', 'user', 'start', 'sslmode', 'ssh'];
export function saveServer(server) {
  if (!/^[\w.-]{1,40}$/.test(server.name)) throw new CasaError('The name of a server has letters, digits, . _ and -, at most 40.', 'NAME');
  const config = readConfig();
  const clean = Object.fromEntries(FIELDS.filter((k) => server[k]).map((k) => [k, k === 'port' ? Number(server[k]) : server[k]]));
  config.servers = [...config.servers.filter((s) => s.name !== clean.name), clean].sort((a, b) => a.name.localeCompare(b.name));
  config.current = clean.name;
  writePrivate(configPath(), `${JSON.stringify(config, null, 2)}\n`);
  return clean;
}
/** What to say about a server whose traffic anyone on the way could read; empty when that is no worry. */
export function openTraffic({ host = '', sslmode, ssh }) {
  if (sslmode !== 'disable' || ssh || !host) return '';
  const near = host.startsWith('/') || !/[.:]/.test(host) || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/.test(host) || /^(::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(host) || /\.(local|localhost|internal|lan)$/i.test(host);
  return near ? '' : 'Without encryption, others on the way can read your data.';
}
export function findServer(name, config = readConfig()) {
  const server = config.servers.find((s) => s.name === name);
  if (!server) throw new CasaError(`There is no server ${name}. See: casa-alameda server list`, 'NO_SERVER');
  return server;
}
export function useServer(name) { const config = readConfig(); findServer(name, config); writePrivate(configPath(), `${JSON.stringify({ ...config, current: name }, null, 2)}\n`); }
export function removeServer(name) {
  const config = readConfig();
  findServer(name, config);
  config.servers = config.servers.filter((s) => s.name !== name);
  if (config.current === name) config.current = config.servers[0]?.name ?? '';
  writePrivate(configPath(), `${JSON.stringify(config, null, 2)}\n`);
}

// ─── PostgreSQL's password file ───
const passPath = () => process.env.PGPASSFILE || join(homedir(), '.pgpass');
const escape = (text) => String(text).replace(/[\\:]/g, '\\$&');
/** host:port:database:user:password, where \ stands before a : or \ that belongs to the text. */
const split = (line) => line.match(/(?:\\.|[^:\\])*(?::|$)/g).slice(0, 5).map((x) => x.replace(/:$/, '').replace(/\\(.)/g, '$1'));
const keyOf = (s) => [s.host, String(s.port ?? 5432), '*', s.user];
const lines = () => (existsSync(passPath()) ? readFileSync(passPath(), 'utf8').split('\n') : []);
export function savedPassword(server) {
  const want = keyOf(server);
  for (const line of lines()) {
    if (!line || line.startsWith('#')) continue;
    const f = split(line);
    if (f.length >= 5 && [0, 1, 3].every((i) => f[i] === '*' || f[i] === want[i]) && f[2] === '*') return f[4];
  }
  return undefined;
}
export function savePassword(server, password) {
  if (/[\r\n]/.test(password)) throw new CasaError('A password with a line break cannot be saved.', 'PASSWORD');
  const mine = `${keyOf(server).map((x) => (x === '*' ? x : escape(x))).join(':')}:`;
  const rest = lines().filter((l) => !l.startsWith(mine));
  while (rest.length && !rest.at(-1)) rest.pop();
  writePrivate(passPath(), `${[`${mine}${escape(password)}`, ...rest].join('\n')}\n`); // first: psql takes the first line that fits
  chmodSync(passPath(), 0o600);
}
