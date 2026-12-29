import { Box, Text } from 'ink';
import { useState } from 'react';
import { isoTime } from '../../../lib/api.mjs';
import { deploy, greet, logins, nameProblem, readerOf, survey, takenBy } from '../../../lib/server.mjs';
import { copy } from '../../clipboard.mjs';
import { Hint, Job, P, Problem, Rows, Screen, useUi, useWork } from '../kit.mjs';
import { C, h } from '../theme.mjs';

export const EDITION_TEXT = { small: '5 shops open, 3.2 million tickets, 1.2 GB', full: '20 shops open, 9.9 million tickets, 3.7 GB' };
export const flagOf = (server) => (server.variables ? '' : ` --server ${server.name}`);
export const whereIs = (server) => (server.variables ? process.env.PGHOST ?? 'this computer' : server.name);
/** What is on the server, to say at once whether a name is free. */
export const useNames = (server) => { const ui = useUi(); return useWork(async (signal) => { const c = await ui.session.open(server); const hello = await greet(c, { signal }); const [databases, roles] = await Promise.all([survey(c, { signal }), logins(c, { signal })]); return { hello, databases, roles }; }, [server.name]); };
/** The way out when a server does not answer. */
export function waysOut(ui, server, error, next) {
  return [...(error.code === 'PASSWORD' ? [{ name: 'Type the password', run: () => ui.swap('password', { server, next }) }] : []), { name: 'Choose another server', run: () => ui.swap('servers', { next }) }, { name: 'Doctor', text: 'looks for the reason', run: () => ui.go('doctor') }];
}
/** A name for a new database, with what is wrong with it while it is typed. */
export function NameScreen({ title, command, server, first, next, onName, children }) {
  const ui = useUi();
  const [name, setName] = useState(first);
  const names = useNames(server);
  if (names.error) return h(Screen, { title, items: waysOut(ui, server, names.error, next) }, h(Problem, { error: names.error }));
  const wrong = nameProblem(name) || (names.data ? takenBy(name, names.data.databases, names.data.roles) : '');
  const items = [{ name: 'Continue', run: () => { if (!wrong && names.data) onName(name); } }, { name: 'Another server…', text: `now ${whereIs(server)}`, run: () => ui.go('servers', { next }) }];
  return h(Screen, { title, command: command(name), fields: [{ label: 'Name of the database', value: name, set: setName }], items },
    h(P, null, `A new database on ${whereIs(server)}${names.data ? `, PostgreSQL ${names.data.hello.version}` : ''}`), children ?? null,
    names.loading && !wrong ? h(Hint, null, 'Looking at the server…') : h(P, { color: wrong ? C.sun : C.teal }, wrong ? `! ${wrong}` : '✓ This name is free.'));
}
export function DeployName() {
  const ui = useUi();
  const server = ui.session.server();
  return h(NameScreen, { title: 'Deploy · 1 of 3 · Database name', command: (name) => `deploy${flagOf(server)} --database ${name || '<name>'}`, server, first: ui.draft.name ?? 'casa_alameda', next: ['deployName'], onName: (name) => { ui.draft.name = name; ui.go('deployEdition', { server, database: name }); } });
}
export function DeployEdition({ server, database }) {
  const ui = useUi();
  const items = ['small', 'full'].map((edition) => ({ name: edition === 'small' ? 'Small' : 'Full', text: EDITION_TEXT[edition], run: () => ui.go('deployReview', { server, database, edition }) }));
  return h(Screen, { title: 'Deploy · 2 of 3 · Edition', command: `deploy${flagOf(server)} --database ${database} --edition small|full`, items }, h(P, null, 'How much data?'), h(Hint, null, 'Both have the whole company and all its history. Small is enough for most tests.'));
}
const commandOf = ({ server, database, edition }) => `deploy${flagOf(server)} --database ${database} --edition ${edition}`;
export function DeployReview(props) {
  const ui = useUi();
  const { server, database, edition } = props;
  const rows = [['Server', whereIs(server)], ['Database', database], ['Read-only login', readerOf(database)], ['Edition', `${edition}, ${EDITION_TEXT[edition]}`], ['History', 'January 2023 to now']].map(([name, text]) => ({ name, text }));
  return h(Screen, { title: 'Deploy · 3 of 3 · Review', command: commandOf(props), items: [{ name: 'Deploy', run: () => ui.swap('deployRun', props) }, { name: 'Change something', run: ui.back }] }, h(P, null, 'This will create:'), h(Rows, { rows }), h(Hint, null, 'The login can read the business tables, not the answer key.'));
}
export const LOAD_STEPS = [{ key: 'create', name: 'Create the database', weight: 0.2 }, { key: 'simulate', name: 'Simulate the years', weight: 4 }, { key: 'write', name: 'Load 63 tables', weight: 3 }, { key: 'finish', name: 'Build the keys', weight: 2 }, { key: 'login', name: 'Create the read-only login', weight: 0.2 }, { key: 'check', name: 'Check the figures', weight: 1.5 }];
/** Passes progress on, with the year that is being simulated. */
export const withYears = (onStep) => (p) => onStep(p.step === 'simulate' ? { ...p, text: `2023 to ${2023 + Math.floor(p.done / 12)}` } : p);

/** What a person needs to connect, with the password of the login hidden until they ask. */
export function LoginRows({ server, made, extra = [] }) {
  const [state, set] = useState({ note: '' });
  const show = made.password && state.show ? made.password : '•'.repeat(12);
  const address = server.variables ? [process.env.PGHOST ?? 'localhost', process.env.PGPORT ?? 5432] : [server.host, server.port ?? 5432];
  const rows = [...extra, ['Address', `${address[0]}, port ${address[1]}`], ['Database', made.database], ['Login', made.reader], ['Password', show]].map(([name, text]) => ({ name, text }));
  return { keys: { c: () => set((s) => ({ ...s, note: copy(made.password) })), s: () => set((s) => ({ ...s, show: !s.show })) }, body: h(Box, { flexDirection: 'column' }, h(Rows, { rows }), h(P, { color: C.sun }, 'The password is shown only now. c copies it, s shows it.'), state.note ? h(P, { color: C.teal }, state.note) : null) };
}
export function DeployRun(props) {
  const ui = useUi();
  const { server, database, edition, asOf } = props;
  const [made, setMade] = useState(null);
  const login = LoginRows({ server, made: made ?? { database, reader: '', password: '' } });
  return h(Job, { title: 'Deploy · Working', command: commandOf(props), steps: LOAD_STEPS,
    work: async ({ signal, onStep }) => { const value = await deploy(await ui.session.open(server), { database, edition, asOf, signal, onStep: withYears(onStep) }); setMade(value); return value; },
    result: (value) => ({ keys: login.keys, items: [...(server.variables ? [] : [{ name: 'Keep it current', text: 'a refresh every day', run: () => ui.go('schedule', { server, database }) }]), { name: 'Back to the menu', run: ui.home }], body: h(Box, { flexDirection: 'column' }, h(P, null, h(Text, { color: C.teal }, 'Done. '), `${database} runs up to ${isoTime(value.asOf)}.`), login.body) }) });
}
