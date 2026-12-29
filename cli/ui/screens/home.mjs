import { Box, Text } from 'ink';
import { useMemo } from 'react';
import { ours } from '../../../lib/server.mjs';
import { ageOf, daysOrHours, isBehind } from '../../../lib/doctor.mjs';
import { failedRuns } from '../../commands.mjs';
import { installed, newest } from '../../update.mjs';
import { Screen, useSize, useUi, useWork } from '../kit.mjs';
import { C, h, wheel } from '../theme.mjs';

const where = (server) => (server.variables ? process.env.PGHOST ?? 'this computer' : server.name);
export function Home() {
  const ui = useUi();
  const { rows, narrow } = useSize();
  const server = ui.session.server();
  const hello = useWork((signal) => ui.session.greet(server, { signal }), [server.name]);
  const mine = useWork(async (signal) => ours(await ui.session.open(server), { signal }), [server.name]);
  const behind = (mine.data ?? []).filter((d) => d.info.current && isBehind(d.info));
  const old = (mine.data ?? []).filter((d) => !d.info.current && !d.info.newer);
  const next = useWork(async (signal) => (installed() ? newest({ signal }) : null)); // quiet when it cannot tell
  const notes = [...(old.length ? [`${old.length} database${old.length > 1 ? 's need' : ' needs'} a rebuild`] : []), ...(behind.length ? [`${behind.length} database${behind.length > 1 ? 's are' : ' is'} behind`] : []), ...failedRuns(server).map((s) => `the daily refresh of ${s.database} failed`)];
  const size = narrow || rows < 32 ? 16 : 24;
  const lines = useMemo(() => wheel(size), [size]);
  const none = server.variables && !process.env.PGHOST && Boolean(hello.error); // nothing was set up yet
  const state = none ? [C.sun, '!', ''] : hello.loading ? [C.soft, '○', 'connecting…'] : hello.data ? [C.teal, '●', 'connected'] : hello.error.code === 'PASSWORD' ? [C.sun, '!', 'needs a password'] : [C.red, '✗', hello.error.code === 'NO_CLIENT' ? 'psql is missing' : 'cannot be reached'];
  const items = [
    ...(hello.error?.code === 'PASSWORD' ? [{ name: 'Type the password', text: `for ${where(server)}`, run: () => ui.go('password', { server }) }] : []),
    { name: 'Deploy a new database', text: none ? 'add your server first' : '', run: () => (none ? ui.go('addServer', { next: ['deployName'] }) : ui.go('deployName')) },
    ...(mine.data?.length ? [{ name: 'My databases', text: `${mine.data.length} on ${where(server)}`, run: () => ui.go('databases') }] : []),
    ...(behind.length ? [{ name: 'Refresh to today', text: behind.length > 1 ? `${behind.length} are behind` : `${behind[0].name} is ${daysOrHours(ageOf(behind[0].info))} behind`, run: () => ui.go('refresh', { server, databases: behind.map((d) => d.name) }) }] : []),
    ...(old.length ? [{ name: 'Rebuild…', text: old.map((d) => d.name).join(', '), run: () => ui.go('rebuild', { server, databases: old.map((d) => d.name) }) }] : []),
    ...(hello.data ? [{ name: 'Back up or restore', run: () => ui.go('backup') }] : []),
    { name: none ? 'Add your server' : 'Servers', text: server.variables ? 'none saved yet' : `using ${server.name}`, run: () => ui.go(none ? 'addServer' : 'servers') },
    { name: 'Doctor', text: 'is everything there?', run: () => ui.go('doctor') },
    ...(next.data?.newer ? [{ name: 'Update this tool', text: `${next.data.version} is out`, run: () => ui.go('update', { next: next.data }) }] : []),
  ];
  return h(Screen, { title: 'Menu', items },
    h(Box, { marginBottom: 1, gap: 3, alignItems: 'center' },
      rows < 20 ? null : h(Box, { flexDirection: 'column', flexShrink: 0 }, lines.map((line, i) => h(Text, { key: i }, line.map((s, j) => h(Text, { key: j, color: s.color }, s.text))))),
      h(Box, { flexDirection: 'column' },
        h(Text, { color: C.milk, bold: true }, 'Casa Alameda'),
        h(Text, { color: C.soft }, 'A coffee company in a database, always up to date.'),
        h(Text, null, ' '),
        h(Text, { color: C.milk }, h(Text, { color: state[0] }, state[1]), none ? ' No server yet' : ` ${where(server)} `, h(Text, { color: C.soft }, state[2])),
        ...notes.map((n) => h(Text, { key: n, color: C.milk }, h(Text, { color: C.sun }, '! '), n)),
        hello.error && !none && hello.error.code !== 'PASSWORD' ? h(Text, { color: C.soft }, hello.error.message.split('\n')[0]) : null)));
}
