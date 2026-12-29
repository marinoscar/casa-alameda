#!/usr/bin/env node
// Writes the pages that are made from the code, DATA-DICTIONARY.md and ANSWER-KEY.md: node docs/build.mjs
import { writeFileSync } from 'node:fs';
import { SHOPS } from '../lib/catalog.mjs';
import { isoDay } from '../lib/dates.mjs';
import { eventsOf } from '../lib/events.mjs';
import { ISSUES } from '../lib/issues.mjs';
import { DOMAINS, TABLES } from '../lib/tables.mjs';

const cell = (text) => (text ?? '').replace(/\|/g, '\\|');
export function dictionary() {
  const lines = ['# Data dictionary', '', `${TABLES.length} tables in ${DOMAINS.length} schemas. Made from \`lib/tables.mjs\` by \`node docs/build.mjs\`: change the definitions, not this file.`, '', 'Only the keys that a source system declared are foreign keys here. Many more columns belong together; [the history](HISTORY.md) explains why.', ''];
  for (const d of DOMAINS) lines.push(`- [\`${d}\`](#${d}): ${TABLES.filter((t) => t.name.startsWith(`${d}.`)).map((t) => t.name.split('.')[1]).join(', ')}`);
  for (const d of DOMAINS) {
    lines.push('', `## ${d}`);
    for (const t of TABLES.filter((x) => x.name.startsWith(`${d}.`))) {
      lines.push('', `### ${t.name}`, '', ...(t.comment ? [t.comment, ''] : []), '| Column | Type | Key | Note |', '|---|---|---|---|');
      for (const c of t.columns) lines.push(`| \`${c.name}\` | ${c.type} | ${[t.key?.includes(c.name) ? 'primary' : '', c.ref ? `→ ${c.ref}` : ''].filter(Boolean).join(', ')} | ${cell(c.comment)} |`);
    }
  }
  return `${lines.join('\n')}\n`;
}
export function answerKey() {
  const lines = ['# Answer key', '', '> **Spoilers.** This page explains what went wrong in the company and what is wrong in the data. Do not give it, or the schema `sample_meta`, to a tool that you want to test.', '',
    'Made by `node docs/build.mjs` from `lib/events.mjs` and `lib/issues.mjs`. A loaded database has its own copy in `sample_meta.events`, `sample_meta.known_issues` and `sample_meta.true_monthly` (the right sales by month and shop). The read-only login cannot see that schema.', '',
    '## Incidents', '', 'Six things go wrong every year, each with a cause in one domain and effects in others. The days and the victims change. These are the ones of the full edition; the shops differ in the small one.', '', '| From | To | What | Cause | Where it shows |', '|---|---|---|---|---|'];
  for (const year of [2023, 2024, 2025, 2026, 2027]) for (const e of Object.values(eventsOf(year, SHOPS)).sort((a, b) => a.from - b.from)) lines.push(`| ${isoDay(e.from)} | ${isoDay(e.to)} | \`${e.code}\` ${e.subject} | ${e.cause} | ${e.effects} |`);
  lines.push('', '## Flaws of the data', '', 'All on purpose. They are what a company collects while it grows.', '', '| Code | Table | What is wrong | What to do |', '|---|---|---|---|');
  for (const [code, name, wrong, right] of ISSUES) lines.push(`| \`${code}\` | \`${name}\` | ${cell(wrong)} | ${cell(right)} |`);
  return `${lines.join('\n')}\n`;
}
if (process.argv[1]?.endsWith('build.mjs')) { writeFileSync(new URL('DATA-DICTIONARY.md', import.meta.url), dictionary()); writeFileSync(new URL('ANSWER-KEY.md', import.meta.url), answerKey()); }
