import { useState } from 'react';
import { openTraffic, readConfig, removeServer, savePassword, saveServer, useServer as pick } from '../../config.mjs';
import { Hint, P, Problem, Rows, Screen, useUi } from '../kit.mjs';
import { C, h } from '../theme.mjs';

const ENCRYPTION = [['prefer', 'when the server offers it'], ['require', 'required'], ['verify-full', 'required, certificate checked'], ['disable', 'none']];
const ENCRYPT = 4; // places of these fields in the form
const SIGN_IN = 6;
const address = (s) => `${s.user}@${s.host}:${s.port ?? 5432}${s.ssh ? ` through ${s.ssh}` : ''}`;

export function Servers({ next }) {
  const ui = useUi();
  const { servers, current } = readConfig();
  const done = () => (next ? ui.go(...next) : ui.home());
  const items = servers.map((s) => ({ name: s.name, text: `${address(s)}${s.name === current ? ' · in use' : ''}`, run: () => { pick(s.name); done(); } }));
  items.push({ name: 'Add a server…', text: 'address, user and password', run: () => ui.go('addServer', { next }) });
  if (servers.length && !next) items.push({ name: 'Forget a server…', text: 'its databases stay', run: () => ui.go('forgetServer') });
  return h(Screen, { title: 'Servers', command: 'server list', items }, h(P, null, servers.length ? 'Which server do you want to use?' : 'Add the PostgreSQL server that will hold Casa Alameda.'));
}
export function ForgetServer() {
  const ui = useUi();
  const items = readConfig().servers.map((s) => ({ name: s.name, text: address(s), run: () => { removeServer(s.name); ui.home(); } }));
  return h(Screen, { title: 'Forget a server', command: 'server remove <name>', items }, h(Hint, null, 'Only this computer forgets it. Nothing changes on the server.'));
}
export function AddServer({ next }) {
  const ui = useUi();
  const [v, set] = useState({ name: '', host: '', port: '5432', user: 'postgres', password: '', sslmode: 'prefer', start: 'postgres', ssh: '' });
  const [state, setState] = useState({});
  const [more, setMore] = useState(-1); // the field that the options open at
  const field = (key, label, more) => ({ label, value: v[key], set: (x) => set((old) => ({ ...old, [key]: x })), ...more });
  const save = async (keep) => {
    const { password, ...typed } = v;
    const server = { ...typed, host: typed.host.trim(), ssh: typed.ssh.trim(), name: typed.name.trim() || typed.host.trim(), port: Number(typed.port) };
    if (!server.host) { setState({ error: new Error('Type the address of the server.') }); return; }
    if (!(server.port > 0 && server.port < 65536)) { setState({ error: new Error('The port is a number from 1 to 65535.') }); return; }
    setState({ busy: true });
    try {
      if (password) ui.session.setPassword(server, password);
      await ui.session.greet(server);
      if (keep && password) savePassword(server, password);
      saveServer(server);
      if (next) ui.swap(...next); else ui.home();
    } catch (error) { setState({ error }); if (error.code === 'NO_DATABASE') setMore(SIGN_IN); }
  };
  const fields = [field('host', 'Address', { hint: 'such as db.example.com' }), field('port', 'Port'), field('user', 'User', { hint: 'may create databases' }), field('password', 'Password', { secret: true })];
  if (more >= 0) fields.push(field('sslmode', 'Encryption', { choices: ENCRYPTION }), field('ssh', 'SSH tunnel', { hint: 'rarely needed: user@host' }), field('start', 'Sign-in database', { hint: 'one that exists already' }), field('name', 'Short name', { hint: 'empty: the address' }));
  const items = state.busy ? [] : [{ name: 'Test and save', text: 'keeps the password in ~/.pgpass', run: () => save(true) }, { name: 'Test, do not keep the password', text: 'asks each time', run: () => save(false) }, ...(more >= 0 ? [] : [{ name: 'More options…', text: 'encryption, SSH tunnel, sign-in database, short name', run: () => setMore(ENCRYPT) }])];
  const open = openTraffic(v);
  return h(Screen, { first: Math.max(0, more), title: 'Add a server', command: 'server add <name> --host <address> --user <user>', fields, items },
    h(Hint, null, `This is only the connection. You name the new database ${next?.[0] === 'deployName' ? 'in the next step' : 'when you deploy it'}.`),
    open ? h(P, { color: C.sun }, `! ${open}`) : null, state.busy ? h(P, { color: C.sun }, 'Connecting…') : null, state.error ? h(Problem, { error: state.error }) : null);
}
export function Password({ server, next }) {
  const ui = useUi();
  const [password, setPassword] = useState('');
  const [state, setState] = useState({});
  const go = async (keep) => {
    setState({ busy: true });
    try {
      ui.session.setPassword(server, password);
      await ui.session.greet(server);
      if (keep) savePassword(server, password);
      if (next) ui.swap(...next); else ui.home();
    } catch (error) { setState({ error }); }
  };
  const items = state.busy ? [] : [{ name: 'Continue', text: 'asks again next time', run: () => go(false) }, ...(server.variables ? [] : [{ name: 'Continue and keep it', text: 'in ~/.pgpass', run: () => go(true) }])];
  return h(Screen, { title: 'Password', fields: [{ label: 'Password', value: password, set: setPassword, secret: true }], items }, server.variables ? null : h(Rows, { rows: [{ name: server.name, text: address(server) }] }), state.error ? h(Problem, { error: state.error }) : null);
}
