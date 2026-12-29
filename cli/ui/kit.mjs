// The parts that every screen is made of.
import { Box, Text, useApp, useInput, usePaste, useWindowSize } from 'ink';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { C, h } from './theme.mjs';

/** Work that must end well when the program is told to stop: { stop, ended }. */
export const running = new Set();

export const Ui = createContext(null);
/** { go(screen, props), back(), home(), quit(), session, version, notes } */
export const useUi = () => useContext(Ui);
/** Read once, by the app: each reader listens to the terminal. */
export function useTerminal() { const { columns = 80, rows = 24 } = useWindowSize(); return { columns, rows, narrow: columns < 64 }; }
export const useSize = () => useUi().size;
/** Runs `work(signal)` when the screen opens and when `keys` change: { loading, data, error }. */
export function useWork(work, keys = []) {
  const [state, set] = useState({ loading: true });
  useEffect(() => {
    const stopper = new AbortController();
    set({ loading: true });
    work(stopper.signal).then((data) => !stopper.signal.aborted && set({ data }), (error) => !stopper.signal.aborted && set({ error }));
    return () => stopper.abort();
  }, keys);
  return state;
}

const MARKS = { ok: ['✓', C.teal], warn: ['!', C.sun], bad: ['✗', C.red], dot: ['·', C.soft] };
/** One line: a mark, a name and what there is to say about it. Below each other in a narrow terminal. */
export function Row({ mark = 'dot', name, text, strong }) {
  const { narrow } = useSize();
  const [sign, color] = MARKS[mark];
  return h(Box, null, h(Box, { width: 3, flexShrink: 0 }, h(Text, { color }, ` ${sign}`)), h(Box, { flexDirection: narrow ? 'column' : 'row', flexGrow: 1 }, h(Box, { width: narrow ? undefined : 32, flexShrink: 0 }, h(Text, { color: strong ? C.sun : C.milk, bold: strong }, name)), text ? h(Text, { color: C.soft }, text) : null));
}
export const Rows = ({ rows }) => h(Box, { flexDirection: 'column', marginBottom: 1 }, rows.map((r, i) => h(Row, { key: i, ...r })));
export const P = ({ children, color = C.milk, gap = 1 }) => h(Box, { marginBottom: gap }, h(Text, { color }, children));
export const Hint = ({ children }) => h(P, { color: C.soft }, children);
/** What went wrong, for a person. */
export const Problem = ({ error }) => h(Box, { marginBottom: 1 }, h(Text, { color: C.red }, '✗ '), h(Text, { color: C.milk }, error.message.split('\n').slice(0, 4).join('\n')));

function Field({ field, on, cursor }) {
  const { narrow } = useSize();
  const shown = field.secret ? '•'.repeat([...field.value].length) : field.value;
  const letters = [...shown];
  const box = field.choices
    ? h(Text, { color: on ? C.sun : C.milk, bold: on }, `◂ ${field.choices.find(([v]) => v === field.value)?.[1] ?? field.value} ▸`)
    : h(Text, { backgroundColor: C.field, color: C.milk }, ` ${letters.slice(0, cursor).join('')}`, on ? h(Text, { inverse: true }, letters[cursor] ?? ' ') : letters[cursor] ?? ' ', `${letters.slice(cursor + 1).join('')}${' '.repeat(Math.max(0, 28 - letters.length))}`);
  return h(Box, { marginBottom: narrow ? 1 : 0 }, h(Box, { width: 3, flexShrink: 0 }, h(Text, { color: C.red }, on ? ' ❯' : '  ')), h(Box, { flexDirection: narrow ? 'column' : 'row' }, h(Box, { width: 24, flexShrink: 0 }, h(Text, { color: on ? C.sun : C.milk, bold: on }, field.label)), box, field.hint && !narrow ? h(Text, { color: C.soft }, `  ${field.hint}`) : null));
}

/**
 * A screen: a title, its content, fields to fill in, and a list to choose from.
 * fields: [{ label, value, set, secret, choices: [[value, text]], hint }]
 * `first` is the place of the cursor, and moves it when it changes.
 * items: [{ name, text, run }]; `command` is what does the same without questions.
 */
export function Screen({ title, command, fields = [], items = [], children, keys = {}, onBack, onStop, first = 0 }) {
  const ui = useUi();
  const { exit } = useApp();
  const { columns, narrow } = useSize();
  const [at, setAt] = useState(first);
  const [cursor, setCursor] = useState([...fields[first]?.value ?? ''].length);
  const [was, setWas] = useState(first);
  if (was !== first) { setWas(first); setAt(first); setCursor([...fields[first]?.value ?? ''].length); } // the screen asks to go there
  const count = fields.length + items.length;
  const here = Math.min(at, Math.max(0, count - 1));
  const field = fields[here];
  const latest = useRef(null); // keys that arrive before the next drawing must see what the last one did
  if (field && !field.choices) latest.current = { value: field.value, cursor: Math.min(cursor, [...field.value].length) };
  const move = (by) => { if (!count) return; const next = (here + by + count) % count; setAt(next); if (fields[next]) setCursor([...fields[next].value].length); };
  const write = (value, place) => { latest.current = { value, cursor: place }; field.set(value); setCursor(place); };
  const insert = (text) => {
    const clean = text.replace(/[\p{Cc}]/gu, '');
    if (!clean || !field || field.choices) return;
    const { value, cursor: c } = latest.current;
    const letters = [...value];
    write([...letters.slice(0, c), clean, ...letters.slice(c)].join(''), c + [...clean].length);
  };
  usePaste(insert);
  useInput((input, key) => {
    if (onStop) { if (key.ctrl && input === 'c') onStop(); return; }
    if (key.ctrl && input === 'c') { ui.quit(); exit(); return; }
    if (key.escape) { (onBack ?? ui.back)(); return; }
    if (key.upArrow || (key.tab && key.shift)) { move(-1); return; }
    if (key.downArrow || key.tab) { move(1); return; }
    if (key.return) { if (field) move(1); else items[here - fields.length]?.run(); return; }
    if (field?.choices) {
      if (key.leftArrow || key.rightArrow || input === ' ') { const i = field.choices.findIndex(([v]) => v === field.value); field.set(field.choices[(i + (key.leftArrow ? -1 : 1) + field.choices.length) % field.choices.length][0]); }
      return;
    }
    if (field) {
      const { value, cursor: c } = latest.current;
      const letters = [...value];
      if (key.leftArrow) write(value, Math.max(0, c - 1));
      else if (key.rightArrow) write(value, Math.min(letters.length, c + 1));
      else if (key.backspace || key.delete) { if (c) write([...letters.slice(0, c - 1), ...letters.slice(c)].join(''), c - 1); } else if (key.ctrl && input === 'u') write('', 0);
      else if (!key.ctrl && !key.meta) insert(input);
      return;
    }
    if (keys[input]) { keys[input](); return; }
    if (/^[1-9]$/.test(input) && items[input - 1]) { items[input - 1].run(); return; }
    if (input === 'q' && ui.atHome) { ui.quit(); exit(); }
  });
  const list = items.map((item, i) => {
    const on = here === fields.length + i;
    const text = h(Text, { color: C.soft }, item.text ?? '');
    const name = h(Text, { color: on ? C.sun : C.milk, bold: on }, `${i + 1}. ${item.name}`);
    return h(Box, { key: i, backgroundColor: on ? C.field : undefined }, h(Box, { width: 3, flexShrink: 0 }, h(Text, { color: C.red }, on ? ' ❯' : '')), h(Box, { flexDirection: narrow ? 'column' : 'row', flexGrow: 1 }, h(Box, { width: narrow ? undefined : 36, flexShrink: 0 }, name), item.text ? text : null));
  });
  const width = Math.min(columns, 100);
  return h(Box, { flexDirection: 'column', width, ...(narrow ? { paddingX: 1 } : { borderStyle: 'round', borderColor: C.line, paddingX: 2 }) },
    h(Box, { marginBottom: 1 }, h(Text, null, h(Text, { color: C.red, bold: true }, 'Casa Alameda'), h(Text, { color: C.soft }, ` ${ui.version} · `), h(Text, { color: C.milk, bold: true }, title))),
    children,
    fields.length ? h(Box, { flexDirection: 'column', marginBottom: 1 }, fields.map((f, i) => h(Field, { key: f.label, field: f, on: here === i, cursor: here === i ? cursor : [...f.value].length }))) : null,
    h(Box, { flexDirection: 'column' }, list),
    h(Box, { flexDirection: 'column', marginTop: 1 },
      h(Text, { color: C.soft }, onStop ? 'ctrl-c stops, nothing is left half done' : ui.atHome ? `${narrow ? '' : '↑↓ move · '}enter select · 1-9 jump · q quit` : `esc back · ${narrow ? '' : '↑↓ move · '}enter ${fields.length ? 'next' : 'select'}`),
      command ? h(Text, { color: C.soft }, 'Same as ', h(Text, { color: C.teal }, `casa-alameda ${command}`)) : null));
}

const BAR = 40;
const Bar = ({ part }) => { const n = Math.round(part * BAR); return h(Box, { marginBottom: 1 }, h(Text, null, '   ', h(Text, { color: C.teal }, '█'.repeat(n)), h(Text, { color: C.line }, '░'.repeat(BAR - n)), h(Text, { color: C.soft }, ` ${Math.floor(part * 100)}%`))); };
/**
 * Runs work and shows its steps: [{ key, name, text, weight }]. work({ signal, onStep }) calls
 * onStep({ step, done, total, text }). `result(value)` gives { body, items, keys } for the end.
 */
export function Job({ title, command, steps, work, result }) {
  const ui = useUi();
  const [at, setAt] = useState({ step: steps[0].key, part: 0, texts: {} });
  const [end, setEnd] = useState(null);
  const stopper = useRef(null);
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    stopper.current = new AbortController();
    const onStep = ({ step, done = 0, total = 1, text }) => { if (steps.some((s) => s.key === step)) setAt((old) => ({ step, part: total ? done / total : 0, texts: text ? { ...old.texts, [step]: text } : old.texts })); };
    const entry = { stop: () => stopper.current.abort() };
    entry.ended = work({ signal: stopper.current.signal, onStep }).then((value) => setEnd({ value }), (error) => setEnd({ error })).finally(() => running.delete(entry));
    running.add(entry);
    return entry.stop;
  }, []);
  const now = steps.findIndex((s) => s.key === at.step);
  const total = steps.reduce((n, s) => n + (s.weight ?? 1), 0);
  const before = steps.slice(0, now).reduce((n, s) => n + (s.weight ?? 1), 0);
  const done = end && !end.error;
  const rows = steps.map((s, i) => ({ mark: done || i < now ? 'ok' : end && i === now ? 'bad' : 'dot', strong: !end && i === now, name: s.name, text: at.texts[s.key] ?? s.text }));
  const shown = done ? result(end.value) : null;
  const items = done ? shown.items ?? [{ name: 'Back to the menu', run: ui.home }] : end ? [{ name: 'Back', run: ui.back }, { name: 'Doctor', text: 'looks for the reason', run: () => ui.swap('doctor') }] : [];
  return h(Screen, { title, command, items, keys: shown?.keys, onBack: done ? ui.home : undefined, onStop: end ? undefined : () => { setStopping(true); stopper.current.abort(); } },
    h(Rows, { rows }),
    end ? null : stopping ? h(P, { color: C.sun }, 'Stopping, and removing what this run made…') : h(Bar, { part: Math.min(1, (before + at.part * (steps[now].weight ?? 1)) / total) }),
    end?.error ? h(Problem, { error: end.error }) : null,
    shown?.body ?? null);
}
