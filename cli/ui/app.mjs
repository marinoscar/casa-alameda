// The terminal UI: a stack of screens. Opened by casa-alameda without a command.
import { render } from 'ink';
import { useMemo, useRef, useState } from 'react';
import { session } from '../commands.mjs';
import { Ui, running, useTerminal } from './kit.mjs';
import { Backup, BackupRun, RestoreFile, RestoreName, RestoreRun, Restores } from './screens/backup.mjs';
import { Database, Databases, Docker, Refresh, Schedule, Scheduled } from './screens/databases.mjs';
import { DeployEdition, DeployName, DeployReview, DeployRun } from './screens/deploy.mjs';
import { Doctor } from './screens/doctor.mjs';
import { Home } from './screens/home.mjs';
import { Rebuild, RebuildRun, Remove, Removed, Update, UpdateRun } from './screens/update.mjs';
import { AddServer, ForgetServer, Password, Servers } from './screens/servers.mjs';
import { h } from './theme.mjs';

const SCREENS = { home: Home, servers: Servers, addServer: AddServer, forgetServer: ForgetServer, password: Password, doctor: Doctor, databases: Databases, database: Database, refresh: Refresh, schedule: Schedule, scheduled: Scheduled, docker: Docker, rebuild: Rebuild, rebuildRun: RebuildRun, remove: Remove, removed: Removed, update: Update, updateRun: UpdateRun, backup: Backup, backupRun: BackupRun, restores: Restores, restoreFile: RestoreFile, restoreName: RestoreName, restoreRun: RestoreRun, deployName: DeployName, deployEdition: DeployEdition, deployReview: DeployReview, deployRun: DeployRun };

export function App({ version, start = [['home']], onRestart = () => {} }) {
  const [stack, setStack] = useState(start);
  const size = useTerminal();
  const draft = useRef({});
  const [name, props] = stack.at(-1);
  const ui = useMemo(() => ({
    session, version,
    go: (screen, more) => setStack((s) => [...s, [screen, more]]),
    swap: (screen, more) => setStack((s) => [...s.slice(0, -1), [screen, { ...more, time: Date.now() }]]),
    draft: draft.current, // what a person typed on the way through several screens
    back: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    home: () => setStack([['home', { time: Date.now() }]]),
    quit: () => {},
    restart: onRestart,
  }), [version]);
  return h(Ui.Provider, { value: { ...ui, size, atHome: name === 'home' } }, h(SCREENS[name], { key: `${stack.length} ${name} ${props?.time ?? ''}`, ...props }));
}
/** Gives true when the person wants the version that was just installed. */
export async function openUi(version) {
  let again = false;
  const app = render(h(App, { version, onRestart: () => { again = true; app.unmount(); } }), { alternateScreen: true, exitOnCtrlC: false });
  for (const name of ['SIGTERM', 'SIGHUP']) process.once(name, async () => { const all = [...running]; for (const r of all) r.stop(); await Promise.all(all.map((r) => r.ended)); app.unmount(); });
  await app.waitUntilExit();
  return again;
}
