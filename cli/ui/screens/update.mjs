import { Text } from 'ink';
import { useState } from 'react';
import { backupsIn } from '../../../lib/backup.mjs';
import { rebuild, removal, remove } from '../../../lib/rebuild.mjs';
import { sizeOf } from '../../commands.mjs';
import { backupFolder } from '../../config.mjs';
import { clearSchedule } from '../../schedule.mjs';
import { installNewest, thisVersion } from '../../update.mjs';
import { Hint, Job, P, Problem, Rows, Screen, useUi, useWork } from '../kit.mjs';
import { C, h } from '../theme.mjs';
import { flagOf, withYears } from './deploy.mjs';

export function Update({ next }) {
  const ui = useUi();
  return h(Screen, { title: 'Update this tool', command: 'update', items: [{ name: 'Update', run: () => ui.swap('updateRun', { next }) }, { name: 'Not now', run: ui.back }] },
    h(Rows, { rows: [{ name: 'You have', text: thisVersion }, { name: 'New', text: next.version }] }),
    next.otherHistory ? h(P, null, h(Text, { color: C.sun }, '! '), 'This version changes the history of the company. Your databases work as before, but need a rebuild before the next refresh. The menu will offer it.') : h(Hint, null, 'Your databases stay as they are.'));
}
export function UpdateRun({ next }) {
  const ui = useUi();
  return h(Job, { title: 'Update · Working', command: 'update', steps: [{ key: 'install', name: `Install ${next.version}`, text: 'the version you have stays until it works' }], work: ({ signal }) => installNewest({ signal }),
    result: () => ({ body: h(P, null, h(Text, { color: C.teal }, 'Done. '), `${next.version} is in place.`), items: [{ name: 'Start the new version', run: ui.restart }] }) });
}
export function Rebuild({ server, databases }) {
  const ui = useUi();
  return h(Screen, { title: 'Rebuild', command: `rebuild${flagOf(server)} --database ${databases[0]}`, items: [{ name: 'Rebuild', run: () => ui.swap('rebuildRun', { server, databases }) }, { name: 'Not now', run: ui.back }] },
    h(Rows, { rows: databases.map((name) => ({ mark: 'warn', name, text: 'has the history of an older version' })) }),
    h(P, null, 'A rebuild makes a new database beside the old one, checks it, then swaps the names. The login and its password stay the same.'),
    h(P, null, h(Text, { color: C.sun }, '! '), 'What you changed yourself stays only in the old database, which is kept with _old at the end of its name.'));
}
export function RebuildRun({ server, databases, asOf, waitSeconds }) {
  const ui = useUi();
  const several = databases.length > 1;
  const steps = databases.flatMap((d) => [['simulate', 'Simulate the years', 4], ['write', 'Load 63 tables', 3], ['finish', 'Build the keys', 2], ['check', 'Check the figures', 1.5], ['swap', 'Swap the names', 0.2]].map(([key, name, weight]) => ({ key: `${d} ${key}`, name: several ? `${d}: ${name.toLowerCase()}` : name, weight })));
  return h(Job, { title: `Rebuild · ${several ? `${databases.length} databases` : databases[0]}`, command: `rebuild${flagOf(server)} --database ${databases[0]}`, steps,
    work: async ({ signal, onStep }) => { const made = []; for (const database of databases) made.push(await rebuild(await ui.session.open(server), { database, asOf, waitSeconds, signal, onStep: withYears((p) => onStep({ ...p, step: `${database} ${p.step}` })) })); return made; },
    result: (made) => ({ body: h(P, null, h(Text, { color: C.teal }, 'Done. '), `Kept: ${made.map((m) => m.kept).join(', ')}. Remove ${several ? 'them' : 'it'} when you are happy.`) }) });
}
export function Remove({ server, database: { name } }) {
  const ui = useUi();
  const [typed, setTyped] = useState('');
  const [state, setState] = useState({});
  const { data, error } = useWork(async (signal) => removal(await ui.session.open(server), name, { signal }));
  const last = backupsIn(backupFolder()).find((b) => b.database === name);
  const go = async () => {
    if (typed !== name) { setState({ error: new Error(`Type ${name} first.`) }); return; }
    setState({ busy: true });
    try { const gone = await remove(await ui.session.open(server), { database: name, confirm: typed }); if (!server.variables) await clearSchedule(server.name, name); ui.swap('removed', { name, gone }); } catch (problem) { setState({ error: problem }); }
  };
  const problem = state.error ?? error;
  return h(Screen, { title: `Remove · ${name}`, command: `remove${flagOf(server)} --database ${name}`, fields: data && !state.busy ? [{ label: 'Type its name to go on', value: typed, set: setTyped }] : [], items: state.busy ? [] : [{ name: 'Keep it', run: ui.back }, ...(data ? [{ name: `Remove ${name}`, run: go }] : [])] },
    h(P, { color: C.red }, `This deletes the database ${name}${data?.reader ? ' and its login' : ''} for good.`),
    data ? h(Rows, { rows: [{ name: 'Holds', text: `${data.info.edition} edition, ${sizeOf(data.info.bytes)}` }, { name: 'Last backup', text: last ? `${new Date(last.at).toLocaleDateString('en-CA')}, ${sizeOf(last.bytes)}` : 'none on this computer' }] }) : null,
    state.busy ? h(P, { color: C.sun }, 'Removing…') : null, problem ? h(Problem, { error: problem }) : null);
}
export function Removed({ name, gone }) {
  const ui = useUi();
  return h(Screen, { title: `Remove · ${name}`, onBack: ui.home, items: [{ name: 'Back to the menu', run: ui.home }] }, h(P, null, h(Text, { color: C.teal }, 'Removed. '), `The database is gone${gone.loginRemoved ? ', and its login too' : ''}.`), gone.reader && !gone.loginRemoved ? h(Hint, null, `The login ${gone.reader} stays, because another database uses it.`) : null);
}
