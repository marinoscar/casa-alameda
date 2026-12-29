// The terminal UI: a stack of screens. Opened by casa-alameda without a command.
import { render } from 'ink';
import { useMemo, useState } from 'react';
import { session } from '../commands.mjs';
import { Ui } from './kit.mjs';
import { Home } from './screens/home.mjs';
import { AddServer, ForgetServer, Password, Servers } from './screens/servers.mjs';
import { h } from './theme.mjs';

const SCREENS = { home: Home, servers: Servers, addServer: AddServer, forgetServer: ForgetServer, password: Password };

export function App({ version, start = [['home']] }) {
  const [stack, setStack] = useState(start);
  const [name, props] = stack.at(-1);
  const ui = useMemo(() => ({
    session, version,
    go: (screen, more) => setStack((s) => [...s, [screen, more]]),
    back: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    home: () => setStack([['home', { time: Date.now() }]]),
    quit: () => {},
  }), [version]);
  return h(Ui.Provider, { value: { ...ui, atHome: name === 'home' } }, h(SCREENS[name], { key: `${stack.length} ${name} ${props?.time ?? ''}`, ...props }));
}
export async function openUi(version) {
  const app = render(h(App, { version }), { alternateScreen: true, exitOnCtrlC: false });
  await app.waitUntilExit();
}
