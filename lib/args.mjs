import { EDITIONS } from './catalog.mjs';

const OPTIONS = {
  load: ['database', 'as-of', 'edition', 'seed', 'reader'], refresh: ['database', 'as-of'], check: ['database', 'max-age-hours'], status: ['database'],
  keep: ['database', 'at', 'edition', 'seed', 'reader'], sql: ['out', 'as-of', 'edition', 'seed', 'reader'],
};
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command === '--help' || command === 'help') return { command: 'help' };
  if (!Object.hasOwn(OPTIONS, command ?? '')) throw new Error(command ? `Unknown command ${command}` : 'A command is missing');
  const given = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--') || !OPTIONS[command].includes(name)) throw new Error(`${command} has no option ${rest[i]}`);
    if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) throw new Error(`--${name} needs a value`);
    given[name] = rest[i + 1];
  }
  if (command === 'sql' && !given.out) throw new Error('--out is missing');
  const edition = given.edition ?? 'small';
  if (!Object.hasOwn(EDITIONS, edition)) throw new Error('--edition must be small or full');
  const maxAgeHours = Number(given['max-age-hours'] ?? 30);
  if (!(maxAgeHours > 0)) throw new Error('--max-age-hours must be a number above 0');
  const at = given.at ?? '09:15';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new Error('--at must be a time of day in UTC, HH:MM');
  return { command, at, edition, maxAgeHours, reader: given.reader ?? '', database: given.database ?? '', out: given.out ?? '', asOf: given['as-of'] ?? '', seed: given.seed ?? 'alameda' };
}
