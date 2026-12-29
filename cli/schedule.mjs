// A refresh every day from this computer: launchd on macOS, a systemd timer or cron on Linux.
// A run that was missed happens when the computer is on again, except with cron.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CasaError, run } from '../lib/psql.mjs';
import { homeFolder, writePrivate } from './config.mjs';

const entry = fileURLToPath(new URL('../casa-alameda.mjs', import.meta.url));
const idOf = (server, database) => `${server}--${database}`;
const folder = () => join(homeFolder(), 'schedules');
const fileOf = (id) => join(folder(), `${id}.json`);
const readJson = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };
/** [{ server, database, at, way, last: { at, ok, message } | undefined }] */
export const schedules = () => (existsSync(folder()) ? readdirSync(folder()).filter((f) => f.endsWith('.json')).map((f) => readJson(join(folder(), f))).filter(Boolean) : []);
export const scheduleOf = (server, database) => schedules().find((s) => s.server === server && s.database === database);
/** Kept after each scheduled run, so that the menu and the doctor can tell. */
export function noteRun(server, database, ok, message) {
  const s = scheduleOf(server, database);
  if (s) writePrivate(fileOf(idOf(server, database)), JSON.stringify({ ...s, last: { at: new Date().toISOString(), ok, message } }, null, 2));
}

const xml = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const quoted = (text) => `'${text.replace(/'/g, "'\\''")}'`;
/** Node as the PATH names it: the real path has the version in it, and is gone after an upgrade. */
const node = () => (process.env.PATH ?? '').split(delimiter).map((d) => join(d, 'node')).find((f) => existsSync(f) && realpathSync(f) === realpathSync(process.execPath)) ?? process.execPath;
const argsOf = (s) => [node(), entry, 'refresh', '--server', s.server, '--database', s.database, '--scheduled'];
/** What the job needs from here: where the client programs and the files of this tool are. */
const environment = () => Object.fromEntries(['PATH', 'CASA_HOME', 'PGPASSFILE'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
const agents = () => join(homedir(), 'Library/LaunchAgents');
const units = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'systemd/user');
const label = (id) => `casa-alameda.${id}`;
const write = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text, { mode: 0o600 }); };

export const plistOf = (s) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${xml(label(idOf(s.server, s.database)))}</string>
  <key>ProgramArguments</key><array>${argsOf(s).map((a) => `<string>${xml(a)}</string>`).join('')}</array>
  <key>EnvironmentVariables</key><dict>${Object.entries(environment()).map(([k, v]) => `<key>${k}</key><string>${xml(v)}</string>`).join('')}</dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>${Number(s.at.slice(0, 2))}</integer><key>Minute</key><integer>${Number(s.at.slice(3))}</integer></dict>
  <key>ProcessType</key><string>Background</string>
</dict></plist>
`;
const systemd = (text) => `"${text.replace(/[\\"]/g, '\\$&').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`;
export const serviceOf = (s) => `[Unit]
Description=Refresh the Casa Alameda database ${s.database}

[Service]
Type=oneshot
${Object.entries(environment()).map(([k, v]) => `Environment=${systemd(`${k}=${v}`).replace(/\$\$/g, '$')}`).join('\n')}
ExecStart=${argsOf(s).map(systemd).join(' ')}
`;
export const timerOf = (s) => `[Unit]
Description=Refresh the Casa Alameda database ${s.database} every day

[Timer]
OnCalendar=*-*-* ${s.at}:00
Persistent=true

[Install]
WantedBy=timers.target
`;
const cronMark = (id) => `# casa-alameda ${id}`;
export const cronLineOf = (s) => `${Number(s.at.slice(3))} ${Number(s.at.slice(0, 2))} * * * ${Object.entries(environment()).map(([k, v]) => `${k}=${quoted(v)}`).join(' ')} ${argsOf(s).map(quoted).join(' ')} >/dev/null 2>&1`.replace(/%/g, '\\%') + ` ${cronMark(idOf(s.server, s.database))}`;
const crontab = async () => run('crontab', ['-l']).catch((error) => { if (/no crontab/i.test(error.message)) return ''; throw error; });
const withoutLine = (text, id) => text.split('\n').filter((l) => l && !l.endsWith(cronMark(id)));

const WAYS = {
  launchd: {
    async set(s, id) { const path = join(agents(), `${label(id)}.plist`); write(path, plistOf(s)); await run('launchctl', ['bootout', `gui/${userInfo().uid}/${label(id)}`]).catch(() => {}); await run('launchctl', ['bootstrap', `gui/${userInfo().uid}`, path]); },
    async clear(id) { await run('launchctl', ['bootout', `gui/${userInfo().uid}/${label(id)}`]).catch(() => {}); rmSync(join(agents(), `${label(id)}.plist`), { force: true }); },
  },
  systemd: {
    async set(s, id) { write(join(units(), `${label(id)}.service`), serviceOf(s)); write(join(units(), `${label(id)}.timer`), timerOf(s)); await run('systemctl', ['--user', 'daemon-reload']); await run('systemctl', ['--user', 'enable', '--now', `${label(id)}.timer`]); },
    async clear(id) { await run('systemctl', ['--user', 'disable', '--now', `${label(id)}.timer`]).catch(() => {}); for (const end of ['service', 'timer']) rmSync(join(units(), `${label(id)}.${end}`), { force: true }); await run('systemctl', ['--user', 'daemon-reload']).catch(() => {}); },
  },
  cron: {
    async set(s, id) { await run('crontab', ['-'], { input: `${[...withoutLine(await crontab(), id), cronLineOf(s)].join('\n')}\n` }); },
    async clear(id) { const text = await crontab(); if (text.includes(cronMark(id))) await run('crontab', ['-'], { input: withoutLine(text, id).map((l) => `${l}\n`).join('') }); },
  },
};
async function wayHere() {
  if (process.platform === 'darwin') return 'launchd';
  if (await run('systemctl', ['--user', 'show-environment']).then(() => true, () => false)) return 'systemd';
  if (await crontab().then(() => true, () => false)) return 'cron';
  throw new CasaError('Neither systemd nor cron works for you here. Install cron, or use the Docker container on the server.', 'NO_SCHEDULER');
}
/** `at` is HH:MM, in the time of this computer. */
export async function setSchedule(server, database, at) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new CasaError('The time is HH:MM, such as 07:30.', 'TIME');
  const id = idOf(server, database);
  await clearSchedule(server, database);
  const s = { server, database, at, way: await wayHere() };
  try { await WAYS[s.way].set(s, id); } catch (error) { await WAYS[s.way].clear(id).catch(() => {}); throw error; }
  writePrivate(fileOf(id), JSON.stringify(s, null, 2));
  return s;
}
export async function clearSchedule(server, database) {
  const s = scheduleOf(server, database);
  if (!s) return false;
  await WAYS[s.way].clear(idOf(server, database));
  rmSync(fileOf(idOf(server, database)), { force: true });
  return true;
}
/** The other way: a container beside the server, which also runs while this computer is off. */
export const dockerSteps = (server, database, info) => `On a machine that is always on and reaches the server:

git clone https://github.com/marinoscar/casa-alameda && cd casa-alameda
docker build -t casa-alameda .
read -rs PGPASSWORD && export PGPASSWORD      # the password of ${server.user ?? 'your user'}
docker run -d --name ${database}-keeper --restart unless-stopped \\
  -e PGHOST=${server.host ?? process.env.PGHOST ?? 'localhost'} -e PGPORT=${server.port ?? 5432} -e PGUSER=${server.user ?? 'postgres'} -e PGPASSWORD -e PGDATABASE=${database} \\
  casa-alameda keep --edition ${info?.edition ?? 'small'} --at 09:15`;
