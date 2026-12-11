#!/usr/bin/env node
// Rewrites data/**/*.yaml with keys in one fixed order, so diffs stay small and files look alike.
//   node scripts/format.mjs          rewrite
//   node scripts/format.mjs --check  fail if a file would change
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { KINDS } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = (name) => JSON.parse(readFileSync(join(ROOT, 'schema', `${name}.schema.json`), 'utf8'));
const common = schema('common');
const HEAD = ['id', 'name', 'aliases', 'manufacturer', 'summary'];
const TAIL = ['notes', 'warnings', 'lifecycle', 'support', 'docs', 'links', 'images', 'price', 'tags', 'verified', 'sources'];

function keyOrder(kind) {
  const own = Object.keys(schema(kind.schema).properties ?? {});
  const base = Object.keys(common.$defs.base.properties);
  return [...new Set([...HEAD, ...own.filter((k) => !TAIL.includes(k)), ...base.filter((k) => !TAIL.includes(k)), ...TAIL])];
}

/** Sorts the top-level keys of a parsed document in place; comments stay with their keys. */
export function format(doc, order) {
  const rank = (k) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  doc.contents.items.sort((a, b) => rank(String(a.key)) - rank(String(b.key)));
  return doc.toString({ lineWidth: 0 });
}

const check = process.argv.includes('--check');
let changed = 0;
for (const kind of KINDS) {
  const dir = join(ROOT, 'data', kind.dir);
  if (!existsSync(dir)) continue;
  const order = keyOrder(kind);
  for (const f of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    const path = join(dir, f);
    const text = readFileSync(path, 'utf8');
    const doc = YAML.parseDocument(text);
    if (doc.errors.length || !YAML.isMap(doc.contents)) continue; // build.mjs reports these
    const want = format(doc, order);
    if (want !== text) {
      changed++;
      if (check) console.log(`data/${kind.dir}/${f}: not formatted`);
      else writeFileSync(path, want);
    }
  }
}
if (check && changed) {
  console.log(`${changed} file(s) need "npm run format"`);
  process.exit(1);
}
if (!check) console.log(`formatted ${changed} file(s)`);
