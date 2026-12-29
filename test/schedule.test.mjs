// The daily refresh. CASA_TEST_SCHEDULE=1 also sets a real one on this computer, runs it and takes it away.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(join(tmpdir(), "casa 100% $x "));
Object.assign(process.env, { CASA_HOME: join(home, 'casa'), PGPASSFILE: join(home, 'pgpass') });
for (const name of ['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE']) delete process.env[name];
const { saveServer } = await import('../cli/config.mjs');
const { clearSchedule, cronLineOf, plistOf, scheduleOf, serviceOf, setSchedule, timerOf } = await import('../cli/schedule.mjs');
const { examine, planRefresh } = await import('../cli/commands.mjs');
const { App } = await import('../cli/ui/app.mjs');
const { h } = await import('../cli/ui/theme.mjs');
const { terminal } = await import('./terminal.mjs');
const server = saveServer({ name: 'away', host: '127.0.0.1', port: 1, user: 'nobody' });
const example = { server: 'away', database: 'casa_x', at: '07:05' };
after(() => rmSync(home, { recursive: true, force: true }));

test('what the schedulers get', () => {
  assert.match(plistOf(example), /<key>Hour<\/key><integer>7<\/integer><key>Minute<\/key><integer>5<\/integer>/);
  assert.match(timerOf(example), /OnCalendar=\*-\*-\* 07:05:00\nPersistent=true/);
  assert.match(serviceOf(example), /ExecStart=".*node" ".*casa-alameda\.mjs" "refresh" "--server" "away" "--database" "casa_x" "--scheduled"/);
  assert.match(serviceOf(example), /CASA_HOME=.*100%% \$x/);
  assert.match(cronLineOf(example), /^5 7 \* \* \* .*100\\% \$x.*# casa-alameda away--casa_x$/);
});
test('a server that needs a person cannot have a schedule', async () => {
  await assert.rejects(planRefresh(server, 'casa_x', '07:05'), { code: 'UNREACHABLE' });
  await assert.rejects(setSchedule('away', 'casa_x', '7:5'), { code: 'TIME' });
  assert.equal(scheduleOf('away', 'casa_x'), undefined);
});
test('cron: set, change and take away, and the lines of others stay', { skip: process.platform === 'darwin' && 'Linux only' }, async () => {
  const bin = join(home, 'bin');
  const table = join(home, 'table');
  mkdirSync(bin);
  writeFileSync(join(bin, 'systemctl'), '#!/bin/sh\nexit 1\n');
  writeFileSync(join(bin, 'crontab'), `#!/bin/sh\nif [ "$1" = -l ]; then cat '${table}' 2>/dev/null || { echo "no crontab for x" >&2; exit 1; }; else cat > '${table}'; fi\n`);
  for (const f of ['systemctl', 'crontab']) chmodSync(join(bin, f), 0o755);
  const path = process.env.PATH;
  process.env.PATH = bin + delimiter + path;
  try {
    assert.equal((await setSchedule('away', 'casa_x', '07:05')).way, 'cron');
    writeFileSync(table, `0 1 * * * mine\n${readFileSync(table, 'utf8')}`);
    await setSchedule('away', 'casa_x', '08:10');
    const lines = readFileSync(table, 'utf8').trim().split('\n');
    assert.equal(lines.length, 2);
    assert.equal(lines[0], '0 1 * * * mine');
    assert.match(lines[1], /^10 8 /);
    // Run the line as cron does: a \% is a %
    const ran = spawnSync('sh', ['-c', lines[1].replace(/^(\S+ ){5}/, '').replaceAll('\\%', '%')], { env: { HOME: home } });
    assert.equal(ran.status, 1);
    assert.match(scheduleOf('away', 'casa_x').last.message, /refused|not found/);
    assert.equal(await clearSchedule('away', 'casa_x'), true);
    assert.equal(readFileSync(table, 'utf8'), '0 1 * * * mine\n');
    assert.equal(await clearSchedule('away', 'casa_x'), false);
  } finally { process.env.PATH = path; }
});
test('a scheduled refresh that failed is told in the menu and by the doctor', async () => {
  const folder = join(home, 'casa/schedules');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'away--casa_x.json'), JSON.stringify({ ...example, way: 'cron' }));
  assert.equal(spawnSync(process.execPath, [fileURLToPath(new URL('../casa-alameda.mjs', import.meta.url)), 'refresh', '--scheduled', '--server', 'away', '--database', 'casa_x']).status, 1);
  const t = terminal(h(App, { version: '1' }));
  await t.see(/! the daily refresh of casa_x failed/);
  t.close();
  const found = (await examine(server, {})).rows.find((r) => r.name === 'Daily refresh');
  assert.equal(found.mark, 'warn');
  assert.match(found.fix, /refresh --server away --database casa_x/);
  rmSync(folder, { recursive: true });
});
test('a real schedule runs on this computer', { skip: process.env.CASA_TEST_SCHEDULE ? false : 'set CASA_TEST_SCHEDULE=1 to run it' }, async (t) => {
  const { way } = await setSchedule('away', 'casa_x', '03:33');
  t.diagnostic(`by ${way}`);
  try {
    const start = { launchd: ['launchctl', 'kickstart', `gui/${userInfo().uid}/casa-alameda.away--casa_x`], systemd: ['systemctl', '--user', 'start', '--no-block', 'casa-alameda.away--casa_x.service'] }[way];
    if (start) {
      const started = spawnSync(start[0], start.slice(1), { encoding: 'utf8' });
      assert.equal(started.status, 0, started.stderr);
      for (let i = 0; i < 150 && !scheduleOf('away', 'casa_x').last; i += 1) await sleep(100);
      assert.match(scheduleOf('away', 'casa_x').last?.message ?? 'it did not run', /refused|not found/);
    }
  } finally { await clearSchedule('away', 'casa_x'); }
  const left = way === 'launchd' ? spawnSync('launchctl', ['list'], { encoding: 'utf8' }).stdout : way === 'systemd' ? spawnSync('systemctl', ['--user', 'list-timers', '--all'], { encoding: 'utf8' }).stdout : spawnSync('crontab', ['-l'], { encoding: 'utf8' }).stdout;
  assert.doesNotMatch(left, /casa-alameda\.away/);
});
