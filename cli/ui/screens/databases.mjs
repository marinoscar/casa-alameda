import { Box, Text } from 'ink';
import { useState } from 'react';
import { read, refresh } from '../../../lib/api.mjs';
import { ageOf, daysOrHours } from '../../../lib/doctor.mjs';
import { mustPass, ours } from '../../../lib/server.mjs';
import { needsCare, planRefresh, tellOf } from '../../commands.mjs';
import { clearSchedule, dockerSteps, scheduleOf } from '../../schedule.mjs';
import { Hint, Job, P, Problem, Rows, Screen, useUi, useWork } from '../kit.mjs';
import { C, h } from '../theme.mjs';
import { flagOf, waysOut, whereIs } from './deploy.mjs';

export function Databases() {
  const ui = useUi();
  const server = ui.session.server();
  const { data, error } = useWork(async (signal) => ours(await ui.session.open(server), { signal }), [server.name]);
  const items = error ? waysOut(ui, server, error, ['databases']) : (data ?? []).map((d) => ({ name: d.name, text: 'open', run: () => ui.go('database', { server, database: d }) }));
  return h(Screen, { title: 'My databases', command: `list${flagOf(server)}`, items }, h(P, null, `On ${whereIs(server)}`),
    error ? h(Problem, { error }) : !data ? h(Hint, null, 'Looking at the server…') : data.length ? h(Rows, { rows: data.map((d) => ({ mark: needsCare(d) ? 'warn' : 'ok', name: d.name, text: tellOf(server, d) })) }) : h(P, null, 'No Casa Alameda databases here yet.'),
    h(Hint, null, 'Other databases on the server are not shown and never touched.'));
}
export function Database({ server, database }) {
  const ui = useUi();
  const { name, info } = database;
  const items = [
    ...(info.current ? [{ name: 'Refresh to today', text: `adds ${daysOrHours(ageOf(info))}`, run: () => ui.go('refresh', { server, databases: [name] }) }] : []),
    { name: 'Keep it current…', text: 'a refresh every day', run: () => ui.go('schedule', { server, database: name }) },
    ...(!info.current && !info.newer ? [{ name: 'Rebuild…', text: 'the history of this version', run: () => ui.go('rebuild', { server, databases: [name] }) }] : []),
    { name: 'Back up', text: 'to a file on this computer', run: () => ui.go('backupRun', { server, database: name }) },
    { name: 'Remove…', text: 'deletes it for good', run: () => ui.go('remove', { server, database }) },
  ];
  return h(Screen, { title: name, command: `status${flagOf(server)} --database ${name}`, items }, h(Rows, { rows: [{ mark: needsCare(database) ? 'warn' : 'ok', name: whereIs(server), text: tellOf(server, database) }] }));
}
/** One or more databases, one after the other. */
export function Refresh({ server, databases, asOf }) {
  const ui = useUi();
  const several = databases.length > 1;
  const steps = databases.flatMap((d) => [{ key: `${d} simulate`, name: several ? `${d}: simulate` : 'Simulate the new days', weight: 4 }, { key: `${d} write`, name: several ? `${d}: write` : 'Write what is new or changed', text: 'all or nothing', weight: 2 }, { key: `${d} check`, name: several ? `${d}: check` : 'Check the figures', weight: 1.5 }]);
  return h(Job, { title: `Refresh · ${several ? `${databases.length} databases` : databases[0]}`, command: `refresh${flagOf(server)} ${several ? '--all' : `--database ${databases[0]}`}`, steps,
    work: async ({ signal, onStep }) => {
      const open = await ui.session.open(server);
      for (const database of databases) {
        const tell = (p) => onStep({ ...p, step: `${database} ${p.step === 'finish' ? 'write' : p.step}`, ...(p.step === 'finish' && { done: 1, total: 1 }) });
        const { since } = await refresh({ ...open, database }, { asOf, signal, onProgress: tell });
        onStep({ step: `${database} write`, done: 1, text: `the last refresh was ${daysOrHours(Date.now() / 1000 / 3600 - since / 3600)} ago` });
        await mustPass({ ...open, database }, { anyAge: asOf !== undefined, signal, onResult: (r, done, total) => tell({ step: 'check', done, total }) });
      }
    },
    result: () => ({ body: h(P, null, h(Text, { color: C.teal }, 'Done. '), `${several ? 'They run' : `${databases[0]} runs`} up to this minute. Earlier days did not change.`), items: [...(several || server.variables || scheduleOf(server.name, databases[0]) ? [] : [{ name: 'Refresh it every day', run: () => ui.go('schedule', { server, database: databases[0] }) }]), { name: 'Back to the menu', run: ui.home }] }) });
}
export function Schedule({ server, database }) {
  const ui = useUi();
  const now = scheduleOf(server.name, database);
  const [at, setAt] = useState(now?.at ?? '07:30');
  const [state, setState] = useState({});
  const save = async () => { setState({ busy: true }); try { ui.swap('scheduled', { database, plan: await planRefresh(server, database, at) }); } catch (error) { setState({ error }); } };
  const items = state.busy ? [] : [
    { name: 'Every day, from this computer', text: `at ${at}, or when it is on again`, run: save },
    { name: 'Every night, on the server', text: 'a small Docker container does it', run: () => ui.go('docker', { server, database }) },
    { name: 'Only when I ask', text: now ? 'takes the schedule away' : '', run: async () => { try { await clearSchedule(server.name, database); ui.swap('scheduled', { database }); } catch (error) { setState({ error }); } } },
  ];
  return h(Screen, { title: 'Keep it current', command: `schedule${flagOf(server)} --database ${database} --daily ${at}`, fields: [{ label: 'Time here', value: at, set: setAt }], items, first: 1 }, h(P, null, `When should ${database} be refreshed?${now ? ` Now: daily at ${now.at}.` : ''}`), state.error ? h(Problem, { error: state.error }) : null);
}
export function Scheduled({ database, plan }) {
  const ui = useUi();
  return h(Screen, { title: 'Keep it current', onBack: ui.home, items: [{ name: 'Back to the menu', run: ui.home }] }, h(P, null, h(Text, { color: C.teal }, 'Saved. '), plan ? `${database} will be refreshed every day at ${plan.at}.` : `${database} is refreshed when you ask.`), plan ? h(Hint, null, plan.way === 'cron' ? 'Cron skips a run while this computer is off. If one fails, the menu and the doctor say so.' : 'If one fails, the menu and the doctor say so.') : null);
}
export function Docker({ server, database }) {
  const ui = useUi();
  const { data, error } = useWork(async (signal) => read(await ui.session.open(server, database), { signal }));
  return h(Screen, { title: 'Every night, on the server', command: `schedule${flagOf(server)} --database ${database} --docker`, items: [{ name: 'Back to the menu', run: ui.home }] }, h(Box, { marginBottom: 1 }, h(Text, { color: C.milk }, error ? error.message : data ? dockerSteps(server, database, data) : '…')), h(Hint, null, 'The time is UTC. Run the command below to copy the steps from your terminal.'));
}
