#!/usr/bin/env node
// Writes the semantic model for Knecta: node knecta/build-model.mjs --database casa_alameda --out model.json
import { writeFileSync } from 'node:fs';
import { buildModel } from './model.mjs';

const args = process.argv.slice(2);
const given = Object.fromEntries(args.flatMap((a, i) => (a.startsWith('--') ? [[a.slice(2), args[i + 1]]] : [])));
const bad = Object.keys(given).some((k) => !['database', 'out'].includes(k)) || args.length !== Object.keys(given).length * 2;
if (bad || !given.out) { console.error('Usage: node knecta/build-model.mjs --out <file.json> [--database casa_alameda]'); process.exit(2); }
const document = buildModel(given.database ?? 'casa_alameda');
writeFileSync(given.out, `${JSON.stringify(document, null, 2)}\n`);
const [m] = document.semantic_model;
console.log(`Wrote ${given.out}: ${m.datasets.length} datasets, ${m.relationships.length} relationships, ${m.metrics.length} metrics.`);
