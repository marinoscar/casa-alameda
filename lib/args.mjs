import { EDITIONS } from './catalog.mjs';

/** What each command takes: options with a value, flags without one, and the names of its words.
 * `core` ones work without the packages. */
export const COMMANDS = {
  load: { core: true, options: ['server', 'database', 'as-of', 'edition', 'seed', 'reader'] },
  refresh: { core: true, options: ['server', 'database', 'as-of'], flags: ['all', 'scheduled'] },
  check: { core: true, options: ['server', 'database', 'max-age-hours'] },
  status: { core: true, options: ['server', 'database'] },
  keep: { core: true, options: ['database', 'at', 'edition', 'seed', 'reader'] },
  sql: { core: true, options: ['out', 'as-of', 'edition', 'seed', 'reader'], needs: ['out'] },
  deploy: { options: ['server', 'database', 'edition', 'seed', 'as-of'], flags: ['yes'], needs: ['database'] },
  list: { options: ['server'] },
  schedule: { options: ['server', 'database', 'daily'], flags: ['off', 'docker'], needs: ['database'] },
  backup: { options: ['server', 'database', 'out'], needs: ['database'] },
  restore: { options: ['server', 'database'], words: ['file'], needs: ['database'] },
  update: { options: ['server'], flags: ['rebuild', 'disconnect', 'yes'] },
  rebuild: { options: ['server', 'database'], flags: ['all', 'disconnect', 'yes'] },
  remove: { options: ['server', 'database', 'confirm'], needs: ['database'] },
  doctor: { options: ['server'] },
  'server add': { options: ['host', 'port', 'user', 'start-database', 'encryption', 'ssh'], flags: ['save-password'], words: ['name'], needs: ['host', 'user'] },
  'server list': {},
  'server use': { words: ['name'] },
  'server remove': { words: ['name'] },
};
const ENCRYPTION = ['prefer', 'require', 'verify-full', 'disable'];
const camel = (name) => name.replace(/-(.)/g, (_, c) => c.toUpperCase());

export function parseArgs(argv) {
  let [command = '', ...rest] = argv;
  if (['--help', '-h', 'help'].includes(command)) return { command: 'help' };
  if (['--version', '-v', 'version'].includes(command)) return { command: 'version' };
  if (Object.keys(COMMANDS).some((c) => c.startsWith(`${command} `))) { command = `${command} ${rest[0] ?? ''}`.trim(); rest = rest.slice(1); }
  if (!Object.hasOwn(COMMANDS, command)) throw new Error(command ? `Unknown command ${command}` : 'A command is missing');
  const { options = [], flags = [], words = [], needs = [] } = COMMANDS[command];
  const given = {};
  const found = [];
  for (let i = 0; i < rest.length; i += 1) {
    const name = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--')) { found.push(rest[i]); continue; }
    if (flags.includes(name)) { given[name] = true; continue; }
    if (!options.includes(name)) throw new Error(`${command} has no option ${rest[i]}`);
    if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) throw new Error(`--${name} needs a value`);
    given[name] = rest[i += 1];
  }
  if (found.length > words.length) throw new Error(`${command} does not take ${found[words.length]}`);
  if (found.length < words.length) throw new Error(`${command} needs a ${words[found.length]}`);
  for (const name of needs) if (!given[name]) throw new Error(`--${name} is missing`);
  const edition = given.edition ?? 'small';
  if (!Object.hasOwn(EDITIONS, edition)) throw new Error('--edition must be small or full');
  const maxAgeHours = Number(given['max-age-hours'] ?? 30);
  if (!(maxAgeHours > 0)) throw new Error('--max-age-hours must be a number above 0');
  const at = given.at ?? '09:15';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new Error('--at must be a time of day in UTC, HH:MM');
  if (given.port && !(Number.isInteger(+given.port) && +given.port > 0 && +given.port < 65536)) throw new Error('--port must be a number from 1 to 65535');
  if (given.encryption && !ENCRYPTION.includes(given.encryption)) throw new Error(`--encryption must be one of ${ENCRYPTION.join(', ')}`);
  return { reader: '', database: '', server: '', out: '', asOf: '', seed: 'alameda', ...Object.fromEntries(Object.entries(given).map(([k, v]) => [camel(k), v])), ...Object.fromEntries(words.map((w, i) => [w, found[i]])), command, at, edition, maxAgeHours };
}
