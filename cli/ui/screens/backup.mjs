import { Box, Text } from 'ink';
import { homedir } from 'node:os';
import { basename, resolve } from 'node:path';
import { useState } from 'react';
import { isoTime } from '../../../lib/api.mjs';
import { backup, backupsIn, restore } from '../../../lib/backup.mjs';
import { ours } from '../../../lib/server.mjs';
import { sizeOf } from '../../commands.mjs';
import { backupFolder } from '../../config.mjs';
import { Hint, Job, P, Problem, Rows, Screen, useUi, useWork } from '../kit.mjs';
import { C, h } from '../theme.mjs';
import { LoginRows, NameScreen, flagOf, waysOut } from './deploy.mjs';

const short = (path) => (path.startsWith(`${homedir()}/`) ? `~${path.slice(homedir().length)}` : path);
const tell = (b) => `${sizeOf(b.bytes)} · ${new Date(b.at).toLocaleDateString('en-CA')}`;
export function Backup() {
  const ui = useUi();
  const server = ui.session.server();
  const { data, error } = useWork(async (signal) => ours(await ui.session.open(server), { signal }), [server.name]);
  const files = backupsIn(backupFolder());
  const items = error ? waysOut(ui, server, error, ['backup']) : [...(data ?? []).slice(0, 7).map((d) => ({ name: `Back up ${d.name}`, text: `about ${sizeOf(d.info.bytes / 10)}`, run: () => ui.go('backupRun', { server, database: d.name }) })), { name: 'Restore a file…', text: 'into a new database', run: () => ui.go('restores') }];
  return h(Screen, { title: 'Back up or restore', command: `backup${flagOf(server)} --database <name>`, items }, h(P, null, `In ${short(backupFolder())}`),
    files.length ? h(Rows, { rows: files.slice(0, 6).map((b) => ({ name: b.database || b.file, text: tell(b) })) }) : h(Hint, null, 'No backups yet.'),
    error ? h(Problem, { error }) : null, h(Hint, null, 'You can always rebuild the same data. A backup keeps what you changed yourself.'));
}
export function BackupRun({ server, database }) {
  const ui = useUi();
  return h(Job, { title: `Back up · ${database}`, command: `backup${flagOf(server)} --database ${database}`, steps: [{ key: 'dump', name: 'Write the file', weight: 9 }, { key: 'verify', name: 'Check the file', text: 'can it be read back?', weight: 2 }],
    work: async (o) => backup(await ui.session.open(server, database), { folder: backupFolder(), ...o }),
    result: (made) => ({ body: h(P, null, h(Text, { color: C.teal }, 'Done. '), `${sizeOf(made.bytes)} in ${short(made.path)}`) }) });
}
export function Restores() {
  const ui = useUi();
  const files = backupsIn(backupFolder()).slice(0, 8);
  const items = [...files.map((b) => ({ name: b.database || b.file, text: tell(b), run: () => ui.go('restoreName', { path: b.path }) })), { name: 'Another file…', run: () => ui.go('restoreFile') }];
  return h(Screen, { title: 'Restore · 1 of 2 · File', command: 'restore <file> --database <new name>', items }, h(P, null, 'Which backup?'));
}
export function RestoreFile() {
  const ui = useUi();
  const [path, setPath] = useState('');
  return h(Screen, { title: 'Restore · 1 of 2 · File', command: 'restore <file> --database <new name>', fields: [{ label: 'Path of the file', value: path, set: setPath }], items: [{ name: 'Continue', run: () => { if (path.trim()) ui.go('restoreName', { path: resolve(path.trim().replace(/^~(?=\/)/, homedir())) }); } }] });
}
export function RestoreName({ path }) {
  const ui = useUi();
  const server = ui.session.server();
  const from = basename(path).match(/^([a-z_][a-z0-9_]*)-\d{4}/)?.[1] ?? 'casa_alameda';
  return h(NameScreen, { title: 'Restore · 2 of 2 · Database name', command: (name) => `restore ${basename(path)}${flagOf(server)} --database ${name || '<name>'}`, server, first: `${from.slice(0, 41)}_restored`, next: ['restoreName', { path }], onName: (database) => ui.swap('restoreRun', { server, path, database }) }, h(Hint, null, `From ${short(path)}. A restore never changes a database that is there.`));
}
export function RestoreRun({ server, path, database }) {
  const ui = useUi();
  const [made, setMade] = useState(null);
  const login = LoginRows({ server, made: made ?? { database, reader: '', password: '' } });
  return h(Job, { title: `Restore · ${database}`, command: `restore ${basename(path)}${flagOf(server)} --database ${database}`, steps: [{ key: 'create', name: 'Create the database', weight: 0.2 }, { key: 'restore', name: 'Load the file', weight: 6 }, { key: 'login', name: 'Create the read-only login', weight: 0.2 }, { key: 'check', name: 'Check the figures', weight: 1.5 }],
    work: async (o) => { const value = await restore(await ui.session.open(server), { path, database, ...o }); setMade(value); return value; },
    result: (value) => ({ keys: login.keys, body: h(Box, { flexDirection: 'column' }, h(P, null, h(Text, { color: C.teal }, 'Done. '), `${database} holds the data up to ${isoTime(value.asOf)}.`), login.body) }) });
}
