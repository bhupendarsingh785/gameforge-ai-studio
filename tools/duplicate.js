#!/usr/bin/env node
/**
 * duplicate.js — ek jaisa function do baar na bane.
 *
 * ## Kyun — Arjun ne sahi pakda
 *
 * *"Tum hamesha galti karti ho — banane se pehle nahin dekhti ki mere
 * paas kya-kya hai. Ek jaise do function bana deti ho, naam alag rakh
 * deti ho."*
 *
 * Naapa: pehle 3 exact duplicate mile. Phir `tools/function_intel/`
 * (Python AST) se **19 exact** mile — Python duplicates bhi.
 *
 * ## Do engine
 *
 * 1. **Python analyzer** (`tools/function_intel/analyze.py`) — REAL AST
 *    for Python, lexical scanner for JS. Cross-language. 778 function.
 * 2. **JS fallback** (neeche) — agar python3 na ho to bhi kaam chale.
 *
 * **Python wala behtar hai** — par JS fallback isliye ki system
 * kisi ek dependency par na atke.
 *
 *   node tools/duplicate.js [--json] [--before <name>]
 *
 * SIDE EFFECT: mapping/duplicate.json likhta hai.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

const ROOT = process.cwd();
const PY = path.join(__dirname, 'function_intel', 'analyze.py');

// ── Python analyzer try karo (behtar) ────────────────────────────
if (fs.existsSync(PY)) {
  const r = spawnSync(process.env.PYTHON || 'python3',
    [PY, ...process.argv.slice(2)],
    { stdio: 'inherit', cwd: ROOT });
  if (!r.error && r.status !== null) process.exit(r.status);
  // Python nahi chala -> fallback
  if (r.error) {
    console.error('  ⚠️  python3 nahi mila — JS fallback use kar raha hoon');
  }
}

// ── JS FALLBACK ──────────────────────────────────────────────────
const JSONOUT = process.argv.includes('--json');
const BEFORE = (() => {
  const i = process.argv.indexOf('--before');
  return i > 0 ? process.argv[i + 1] : null;
})();

function walkDir(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '__pycache__'].includes(e.name)) continue;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walkDir(fp, out);
    else if (e.name.endsWith('.js')) out.push(fp);
  }
  return out;
}

function normalize(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function shingles(norm, k) {
  k = k || 4;
  const toks = norm.split(/[\s(){}\[\];,=+\-*/%<>!&|?:.]+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + k <= toks.length; i++) set.add(toks.slice(i, i + k).join(' '));
  return set;
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

const files = [];
for (const d of ['engine', 'asei', 'forge', 'tools']) walkDir(path.join(ROOT, d), files);

const fns = [];
for (const fp of files) {
  const rel = path.relative(ROOT, fp);
  const lines = fs.readFileSync(fp, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(?:function\s+(\w+)|(?:var|let|const)\s+(\w+)\s*=\s*function|\s*(\w+)\s*:\s*function)/);
    if (!m) continue;
    const name = m[1] || m[2] || m[3];
    if (!name) continue;
    let depth = 0, started = false, body = [];
    for (let j = i; j < lines.length; j++) {
      const l = lines[j];
      depth += (l.match(/\{/g) || []).length - (l.match(/\}/g) || []).length;
      if (!started && l.includes('{')) started = true;
      body.push(l);
      if (started && depth <= 0) break;
    }
    if (!started) continue;
    const norm = normalize(body.join('\n'));
    if (norm.length < 40) continue;
    fns.push({ file: rel, name, line: i + 1, norm, shingles: shingles(norm), len: norm.length });
  }
}

if (BEFORE) {
  const q = BEFORE.toLowerCase();
  const matches = fns.filter(f => f.name.toLowerCase() === q ||
    f.name.toLowerCase().includes(q) || q.includes(f.name.toLowerCase()));
  if (JSONOUT) console.log(JSON.stringify({ query: BEFORE, matches: matches.map(f => ({ file: f.file, name: f.name, line: f.line })) }, null, 1));
  else {
    console.log('='.repeat(64));
    console.log(`PEHLE CHECK — "${BEFORE}" already hai?`);
    console.log('='.repeat(64));
    if (!matches.length) console.log(`\n  ✅ "${BEFORE}" jaisa kuch nahi mila`);
    else {
      console.log(`\n  ⚠️  ${matches.length} milta-julta ALREADY hai:`);
      matches.forEach(f => console.log(`    ${f.file}:${f.line}  ${f.name}`));
    }
  }
  process.exit(matches.length ? 1 : 0);
}

const exact = new Map();
for (const f of fns) {
  if (!exact.has(f.norm)) exact.set(f.norm, []);
  exact.get(f.norm).push(f);
}
const exactGroups = [...exact.values()].filter(g => g.length > 1);

const nearGroups = [];
const seenPair = new Set();
const buckets = new Map();
for (const f of fns) {
  const b = Math.floor(f.len / 100);
  if (!buckets.has(b)) buckets.set(b, []);
  buckets.get(b).push(f);
}
for (const [, list] of buckets) {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.norm === b.norm) continue;
      const key = a.file + a.line + '|' + b.file + b.line;
      if (seenPair.has(key)) continue;
      seenPair.add(key);
      const sim = jaccard(a.shingles, b.shingles);
      if (sim >= 0.8) nearGroups.push({ a, b, sim });
    }
  }
}
nearGroups.sort((x, y) => y.sim - x.sim);

const total = exactGroups.length + nearGroups.length;
if (JSONOUT) {
  console.log(JSON.stringify({
    functions: fns.length,
    exact: exactGroups.map(g => g.map(f => ({ file: f.file, name: f.name, line: f.line }))),
    near: nearGroups.slice(0, 20).map(g => ({ sim: +g.sim.toFixed(2),
      a: { file: g.a.file, name: g.a.name, line: g.a.line },
      b: { file: g.b.file, name: g.b.name, line: g.b.line } })),
    total, engine: 'js-fallback'
  }, null, 1));
} else {
  console.log('='.repeat(70));
  console.log(`DUPLICATE DETECTION (JS fallback) — ${fns.length} function`);
  console.log('='.repeat(70));
  if (!total) console.log('\n  ✅ koi duplicate nahi');
  else {
    if (exactGroups.length) {
      console.log(`\n-- EXACT (${exactGroups.length}) --`);
      for (const g of exactGroups) {
        console.log(`  ⚠️  "${g[0].name}" ${g.length} jagah:`);
        g.forEach(f => console.log(`       ${f.file}:${f.line}`));
      }
    }
    if (nearGroups.length) {
      console.log(`\n-- NEAR (${nearGroups.length}) --`);
      for (const g of nearGroups.slice(0, 10))
        console.log(`  ${(g.sim * 100).toFixed(0)}%  ${g.a.file}:${g.a.line} ${g.a.name}  <->  ${g.b.file}:${g.b.line} ${g.b.name}`);
    }
  }
  console.log('\n' + '='.repeat(70));
  console.log(`  ${exactGroups.length} exact · ${nearGroups.length} near`);
}

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'duplicate.json'),
  JSON.stringify({ when: new Date().toISOString(), functions: fns.length,
    exact: exactGroups.map(g => g.map(f => ({ file: f.file, name: f.name, line: f.line }))),
    near: nearGroups.slice(0, 50).map(g => ({ sim: +g.sim.toFixed(2),
      a: { file: g.a.file, name: g.a.name, line: g.a.line },
      b: { file: g.b.file, name: g.b.name, line: g.b.line } })),
    total, engine: 'js-fallback' }, null, 1));

process.exit(exactGroups.length ? 1 : 0);
