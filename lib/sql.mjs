// The SQL for psql, in pieces. The rows come from the files that Out wrote.
import { createReadStream, existsSync } from 'node:fs';
import { isoTime } from './dates.mjs';
import { ALL_TABLES } from './out.mjs';
import { KIT_VERSION } from './simulate.mjs';
import { DOMAINS, META } from './tables.mjs';

const literal = (value) => `'${String(value).replace(/'/g, "''")}'`;
const quoted = (name) => `"${name.replace(/"/g, '""')}"`;

const createTable = (t) => [`CREATE TABLE ${t.name} (`, t.columns.map((c) => `  ${c.name} ${c.type}${c.required ? ' NOT NULL' : ''}`).join(',\n'), ');',
  ...(t.comment ? [`COMMENT ON TABLE ${t.name} IS ${literal(t.comment)};`] : []), ...t.columns.filter((c) => c.comment).map((c) => `COMMENT ON COLUMN ${t.name}.${c.name} IS ${literal(c.comment)};`)].join('\n');
const keysOf = (t) => [...(t.key ? [`ALTER TABLE ${t.name} ADD PRIMARY KEY (${t.key.join(', ')});`] : []), ...t.indexes.map((x) => `CREATE INDEX ON ${t.name} (${x});`)];
const referencesOf = (t) => t.columns.filter((c) => c.ref).map((c) => `ALTER TABLE ${t.name} ADD FOREIGN KEY (${c.name}) REFERENCES ${c.ref};`);

/** A login may read the business and not the answer key. */
export const grantsTo = (reader) => `GRANT USAGE ON SCHEMA ${DOMAINS.join(', ')} TO ${quoted(reader)};\nGRANT SELECT ON ALL TABLES IN SCHEMA ${DOMAINS.join(', ')} TO ${quoted(reader)};\n`;

/**
 * `load` creates everything and stops when a schema is there already. `refresh` adds the
 * new rows and changes the ones that are different. Both are one transaction.
 */
export async function* sqlOf(mode, { out, asOf, seed, edition, reader }) {
  yield `-- Casa Alameda, an invented company, up to ${isoTime(asOf)}
\\set ON_ERROR_STOP on
SET client_encoding = 'UTF8';
SET client_min_messages = warning;
SET TIME ZONE 'UTC';
SET synchronous_commit = off;
SET maintenance_work_mem = '256MB';
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('casa-alameda')) \\g /dev/null
`;
  const schemas = [...DOMAINS, META];
  if (mode === 'load') {
    yield `DO $$
DECLARE found text;
BEGIN
  SELECT string_agg(nspname, ', ') INTO found FROM pg_namespace WHERE nspname IN (${schemas.map(literal).join(', ')});
  IF found IS NOT NULL THEN RAISE EXCEPTION 'This database already has the schema(s) %. Load into an empty database, or use refresh.', found; END IF;
END $$;
${schemas.map((s) => `CREATE SCHEMA ${s};`).join('\n')}
${ALL_TABLES.map(createTable).join('\n')}
`;
  } else {
    yield `DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ${META}.data_info WHERE kit_version = ${KIT_VERSION} AND seed = ${literal(seed)} AND edition = ${literal(edition)} AND as_of <= ${literal(isoTime(asOf))}) THEN
    RAISE EXCEPTION 'The data changed while the new rows were made, or they are newer. Try again.';
  END IF;
END $$;
`;
  }
  for (const t of ALL_TABLES) {
    const path = out.pathOf(t.name);
    if (!existsSync(path)) continue;
    const columns = t.columns.map((c) => c.name);
    const target = mode === 'load' ? t.name : `new_${t.name.replace('.', '_')}`;
    if (mode === 'refresh') yield `CREATE TEMP TABLE ${target} (LIKE ${t.name}) ON COMMIT DROP;\n`;
    yield `COPY ${target} (${columns.join(', ')}) FROM stdin;\n`;
    yield* createReadStream(path, { highWaterMark: 1 << 20 });
    yield '\\.\n';
    if (mode === 'load') continue;
    const rest = columns.filter((c) => !t.key?.includes(c));
    if (t.frozen) yield `INSERT INTO ${t.name} SELECT * FROM ${target} WHERE NOT EXISTS (SELECT 1 FROM ${t.name});\n`;
    else yield `INSERT INTO ${t.name} AS old SELECT * FROM ${target} ON CONFLICT (${t.key.join(', ')}) DO ${rest.length ? `UPDATE SET ${rest.map((c) => `${c} = excluded.${c}`).join(', ')} WHERE (${rest.map((c) => `old.${c}`).join(', ')}) IS DISTINCT FROM (${rest.map((c) => `excluded.${c}`).join(', ')})` : 'NOTHING'};\n`;
    yield `DROP TABLE ${target};\n`;
  }
  if (mode === 'load') {
    yield `${ALL_TABLES.flatMap(keysOf).join('\n')}\n${ALL_TABLES.flatMap(referencesOf).join('\n')}\n`;
    if (reader) yield grantsTo(reader);
  }
  yield `${ALL_TABLES.map((t) => `ANALYZE ${t.name};`).join('\n')}\nCOMMIT;\n`;
}
