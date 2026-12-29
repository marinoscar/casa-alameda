import { Box, Text } from 'ink';
import { useState } from 'react';
import { examine } from '../../commands.mjs';
import { Hint, P, Problem, Rows, Screen, useUi, useWork } from '../kit.mjs';
import { C, h } from '../theme.mjs';
import { flagOf } from './deploy.mjs';

export function Doctor() {
  const ui = useUi();
  const server = ui.session.server();
  const [rows, setRows] = useState([]);
  const { loading, error } = useWork((signal) => examine(server, { signal, onRow: (r) => { if (!signal.aborted) setRows((old) => [...old, r]); } }));
  const wrong = rows.filter((r) => r.mark !== 'ok');
  const groups = [...Map.groupBy(rows, (r) => r.group)];
  return h(Screen, { title: 'Doctor', command: `doctor${flagOf(server)}`, items: loading ? [] : [{ name: 'Check again', run: () => ui.swap('doctor') }, { name: 'Back', run: ui.back }] },
    ...groups.map(([group, list]) => h(Box, { key: group, flexDirection: 'column' }, h(Hint, null, group), h(Rows, { rows: list }))),
    loading ? h(P, { color: C.sun }, 'Looking…') : error ? h(Problem, { error }) : wrong.length ? h(Box, { flexDirection: 'column', marginBottom: 1 }, ...wrong.map((r, i) => h(P, { key: i, gap: 0 }, h(Text, { color: C.sun }, `To fix ${r.name}: `), r.fix))) : h(P, { color: C.teal }, 'All is well.'));
}
