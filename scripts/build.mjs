#!/usr/bin/env node
// Reads data/**/*.yaml, checks every entry against its schema and the references
// between entries, and writes the published formats to dist/.
//   node scripts/build.mjs           build dist/
//   node scripts/build.mjs --check   only check, write nothing
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, rmSync, cpSync, statSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import YAML from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { checkSupport, linesIn, supportByLine, hasRanges } from './versions.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const DIST = join(ROOT, 'dist');
export const SCHEMA_VERSION = 1;
/** Data and schemas; pictures carry their own license in image.license */
export const LICENSE = 'CC-BY-SA-4.0';

/** folder in data/ → schema file and the key in hardware.json */
export const KINDS = [
  { dir: 'manufacturers', schema: 'manufacturer', key: 'manufacturers' },
  { dir: 'targets', schema: 'target', key: 'targets' },
  { dir: 'boards', schema: 'board', key: 'boards' },
  { dir: 'cameras', schema: 'camera', key: 'cameras' },
  { dir: 'chipsets', schema: 'chipset', key: 'chipsets' },
  { dir: 'wifi', schema: 'wifi', key: 'wifi' },
  { dir: 'antennas', schema: 'antenna', key: 'antennas' },
  { dir: 'flight-controllers', schema: 'flight-controller', key: 'flight_controllers' },
  { dir: 'fc-firmware', schema: 'fc-firmware', key: 'fc_firmware' },
];

function makeAjv() {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, useDefaults: false });
  addFormats(ajv);
  for (const f of readdirSync(join(ROOT, 'schema')).filter((f) => f.endsWith('.json'))) {
    ajv.addSchema(JSON.parse(readFileSync(join(ROOT, 'schema', f), 'utf8')));
  }
  return ajv;
}

/** Loads and checks everything. Returns { db, errors }. */
export function load() {
  const ajv = makeAjv();
  const errors = [];
  const db = {};
  for (const kind of KINDS) {
    const validate = ajv.getSchema(`https://openhd.github.io/hardware/schema/${kind.schema}.schema.json`);
    const dir = join(DATA, kind.dir);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort() : [];
    db[kind.key] = [];
    for (const f of files) {
      const where = `data/${kind.dir}/${f}`;
      let entry;
      try {
        entry = YAML.parse(readFileSync(join(dir, f), 'utf8'), { prettyErrors: true });
      } catch (e) {
        errors.push(`${where}: ${e.message}`);
        continue;
      }
      if (!validate(entry)) {
        for (const e of validate.errors) errors.push(`${where}: ${e.instancePath || '/'} ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}${e.params?.unevaluatedProperty ? ` (${e.params.unevaluatedProperty})` : ''}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(', ')})` : ''}`);
        continue;
      }
      for (const e of checkSupport(entry.support)) errors.push(`${where}: ${e}`);
      if (entry.id !== basename(f, extname(f))) errors.push(`${where}: id "${entry.id}" must equal the file name`);
      db[kind.key].push(entry);
    }
  }
  errors.push(...checkReferences(db));
  return { db, errors };
}

export function checkReferences(db) {
  const errors = [];
  const ids = Object.fromEntries(Object.entries(db).map(([k, list]) => [k, new Set(list.map((e) => e.id))]));
  const ref = (where, kind, id, what) => {
    if (id !== undefined && !ids[kind].has(id)) errors.push(`${where}: ${what} "${id}" does not exist in data/${KINDS.find((k) => k.key === kind).dir}`);
  };
  for (const kind of KINDS) {
    for (const e of db[kind.key]) {
      const where = `data/${kind.dir}/${e.id}.yaml`;
      if (kind.key !== 'manufacturers') ref(where, 'manufacturers', e.manufacturer, 'manufacturer');
      for (const img of [...(e.images ?? []), ...(e.logo ? [e.logo] : [])]) {
        if (!existsSync(join(ROOT, img.file))) errors.push(`${where}: image ${img.file} is missing`);
      }
    }
  }
  const makers = new Map(db.manufacturers.map((m) => [m.id, m]));
  for (const t of db.targets) {
    if (!makers.get(t.manufacturer)?.imagewriter) errors.push(`data/targets/${t.id}.yaml: manufacturer "${t.manufacturer}" needs an imagewriter block (icon, position)`);
  }
  for (const b of db.boards) ref(`data/boards/${b.id}.yaml`, 'targets', b.target, 'target');
  for (const c of db.cameras) for (const b of c.boards ?? []) ref(`data/cameras/${c.id}.yaml`, 'boards', b, 'board');
  for (const w of db.wifi) ref(`data/wifi/${w.id}.yaml`, 'chipsets', w.chipset, 'chipset');
  for (const f of db.flight_controllers) for (const fw of f.firmware ?? []) ref(`data/flight-controllers/${f.id}.yaml`, 'fc_firmware', fw, 'firmware');
  // Every image file must belong to an entry, so nothing unlicensed slips in unnoticed
  const used = new Set(Object.values(db).flat().flatMap((e) => [...(e.images ?? []), ...(e.logo ? [e.logo] : [])].map((i) => i.file)));
  const imgRoot = join(ROOT, 'images');
  if (existsSync(imgRoot)) {
    for (const sub of readdirSync(imgRoot)) {
      if (!statSync(join(imgRoot, sub)).isDirectory()) continue;
      for (const f of readdirSync(join(imgRoot, sub))) {
        if (!used.has(`images/${sub}/${f}`)) errors.push(`images/${sub}/${f}: not used by any entry`);
      }
    }
  }
  return errors;
}

const byName = (a, b) => a.name.localeCompare(b.name, 'en');
const byPosition = (a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || byName(a, b);

/** Adds the reverse links and sorts, so every consumer gets the same view. */
export function assemble(db, { commit = null, generated = null } = {}) {
  const out = structuredClone(db);
  const boardsOf = (t) => out.boards.filter((b) => b.target === t.id).map((b) => b.id);
  for (const t of out.targets) t.boards = boardsOf(t);
  for (const c of out.chipsets) c.adapters = out.wifi.filter((w) => w.chipset === c.id).map((w) => w.id);
  for (const b of out.boards) b.cameras = out.cameras.filter((c) => (c.boards ?? []).includes(b.id)).map((c) => c.id);
  out.manufacturers.sort((a, b) => (a.imagewriter?.position ?? 1e9) - (b.imagewriter?.position ?? 1e9) || byName(a, b));
  out.targets.sort(byPosition);
  out.fc_firmware.sort(byPosition);
  for (const k of ['boards', 'cameras', 'chipsets', 'wifi', 'antennas', 'flight_controllers']) out[k].sort(byName);
  // support: one status per line for tables; the ranges as written stay in support_ranges
  const all = Object.values(out).flat();
  const lines = linesIn(all.flatMap((e) => Object.keys(e.support ?? {})));
  for (const e of all) {
    if (!e.support) continue;
    if (hasRanges(e.support)) e.support_ranges = e.support;
    e.support = supportByLine(e.support, lines);
  }
  const counts = Object.fromEntries(KINDS.map((k) => [k.key, out[k.key].length]));
  return { schema_version: SCHEMA_VERSION, license: LICENSE, generated, commit, lines, counts, ...out };
}

/** Igor's devices and manufacturers, the same shape as Igor's own catalog feed. */
export function igorView(hw) {
  const makers = new Map(hw.manufacturers.map((m) => [m.id, m]));
  const used = new Set(hw.targets.map((t) => t.manufacturer));
  return {
    schema_version: SCHEMA_VERSION,
    license: LICENSE,
    generated: hw.generated,
    commit: hw.commit,
    manufacturers: hw.manufacturers.filter((m) => m.imagewriter && used.has(m.id)).map((m) => ({
      slug: m.id, name: m.name, description: m.description ?? '', icon: m.imagewriter.icon, position: m.imagewriter.position,
    })),
    devices: hw.targets.map((t) => ({
      slug: t.id, name: t.name, manufacturer: t.manufacturer, manufacturer_name: makers.get(t.manufacturer).name,
      description: t.description ?? '', icon: t.icon ?? '', position: t.position, archived: t.archived ?? false, boards: t.boards,
    })),
  };
}

const csvCell = (v) => {
  if (v === undefined || v === null) return '';
  const s = Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? (x.url ?? x.count + 'x ' + x.connector) : x)).join('; ')
    : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}=${typeof x === 'object' ? JSON.stringify(x) : x}`).join('; ') : String(v);
  return /[",\n;]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};

export function toCsv(list) {
  const skip = new Set(['images', 'notes', 'logo']);
  const cols = [...new Set(list.flatMap((e) => Object.keys(e)))].filter((c) => !skip.has(c));
  return [cols.join(','), ...list.map((e) => cols.map((c) => csvCell(e[c])).join(','))].join('\n') + '\n';
}

function git(...args) {
  try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; }
}

function main() {
  const check = process.argv.includes('--check');
  const { db, errors } = load();
  if (errors.length) {
    console.error(`${errors.length} problem(s):\n` + errors.map((e) => '  ' + e).join('\n'));
    process.exit(1);
  }
  const hw = assemble(db, { commit: git('rev-parse', 'HEAD'), generated: git('log', '-1', '--format=%cI') ?? new Date().toISOString() });
  console.log(Object.entries(hw.counts).map(([k, n]) => `${k} ${n}`).join(', '));
  if (check) return;

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(join(DIST, 'csv'), { recursive: true });
  const json = (file, v) => writeFileSync(join(DIST, file), JSON.stringify(v, null, 2) + '\n');
  json('hardware.json', hw);
  json('igor.json', igorView(hw));
  for (const k of KINDS) {
    json(`${k.dir}.json`, { schema_version: SCHEMA_VERSION, license: LICENSE, generated: hw.generated, commit: hw.commit, [k.key]: hw[k.key] });
    writeFileSync(join(DIST, 'csv', `${k.dir}.csv`), toCsv(hw[k.key]));
  }
  cpSync(join(ROOT, 'schema'), join(DIST, 'schema'), { recursive: true });
  if (existsSync(join(ROOT, 'images'))) cpSync(join(ROOT, 'images'), join(DIST, 'images'), { recursive: true });
  writeFileSync(join(DIST, '.nojekyll'), '');
  // Data for programs, not for search engines (a robots.txt below the domain root is only a hint)
  writeFileSync(join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  writeFileSync(join(DIST, 'index.html'), indexPage(hw));
  console.log('wrote dist/');
}

function indexPage(hw) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const rows = KINDS.map((k) => `<tr><td>${esc(k.dir)}</td><td>${hw.counts[k.key]}</td><td><a href="${k.dir}.json">JSON</a> · <a href="csv/${k.dir}.csv">CSV</a> · <a href="schema/${k.schema}.schema.json">schema</a></td></tr>`).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>OpenHD hardware database</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1b1f24}a{color:#005f91}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:.35rem .5rem;border-bottom:1px solid #d0d7de}code{background:#f3f4f6;padding:0 .25rem}</style></head>
<body><h1>OpenHD hardware database</h1>
<p>Machine-readable data behind the <a href="https://openhdfpv.org/">OpenHD</a> hardware catalog. Edit it on <a href="https://github.com/OpenHD/hardware">GitHub</a>.</p>
<p>Everything in one file: <a href="hardware.json"><code>hardware.json</code></a>. Igor's devices: <a href="igor.json"><code>igor.json</code></a>.</p>
<table><thead><tr><th>Kind</th><th>Entries</th><th>Files</th></tr></thead><tbody>
${rows}
</tbody></table>
<p>Data and schemas: <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, OpenHD contributors. Pictures: see the license of each entry.</p>
<p>Built from <code>${esc(hw.commit ?? 'local')}</code> on ${esc(hw.generated ?? '')}.</p></body></html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
