// Takes the rows and keeps them as COPY text in one file for each table.
import { closeSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { META_TABLES, TABLES } from './tables.mjs';

export const ALL_TABLES = [...TABLES, ...META_TABLES];

export function copyValue(value) {
  if (value === null || value === undefined || value === '') return '\\N';
  if (value === true) return 't';
  if (value === false) return 'f';
  if (typeof value === 'number') return String(value);
  return /[\\\t\n\r]/.test(value) ? value.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r') : value;
}

export class Out {
  /** `since`: the day up to which the rows are known already; null for all of them. */
  constructor(folder, since = null) {
    this.folder = folder;
    this.tables = new Map(ALL_TABLES.map((t) => [t.name, { from: since === null ? -Infinity : since - t.days, width: t.columns.length, text: [], size: 0, count: 0, file: null }]));
  }
  wants(name, n) { return n >= this.tables.get(name).from; }
  /** `n` is the day on which the row was born: it decides if a refresh looks at it again. */
  row(name, n, values) {
    const t = this.tables.get(name);
    if (n < t.from) return;
    if (values.length !== t.width) throw new Error(`${name}: ${values.length} values for ${t.width} columns`);
    this.line(name, values.map(copyValue).join('\t'), t);
  }
  /** The values are made in any case, so that the random numbers after them do not depend on the end of the data. */
  when(yes, name, n, values) { if (yes) this.row(name, n, values); }
  line(name, text, t = this.tables.get(name)) {
    t.text.push(text);
    t.size += text.length;
    t.count += 1;
    if (t.size > 1 << 20) this.flush(name, t);
  }
  pathOf(name) { return join(this.folder, `${name}.copy`); }
  flush(name, t) {
    if (!t.text.length) return;
    t.file ??= openSync(this.pathOf(name), 'w');
    writeSync(t.file, `${t.text.join('\n')}\n`);
    t.text = [];
    t.size = 0;
  }
  close() {
    for (const [name, t] of this.tables) { this.flush(name, t); if (t.file !== null) closeSync(t.file); }
  }
  countOf(name) { return this.tables.get(name).count; }
}
