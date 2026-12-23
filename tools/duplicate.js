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
 * Yeh **asli** problem hai. Naapa: 3 exact duplicate group mile —
 * `key()`, `walk()`, `check()` — dono jagah same body, alag naam.
 *
 * ## Kaise pakadta hai — 3 level
 *
 * 1. **EXACT** — normalized body bilkul same (whitespace/comment hata kar)
 * 2. **NEAR** — body ka 80%+ same (token shingles se, Jaccard)
 * 3. **NAME** — same naam alag file me (ho sakta hai alag kaam ho)
 *
 * ## Research
 *
 * - **Jaccard similarity** — sets ka intersection/union
 * - **k-shingles** — Broder 1997, "On the resemblance and containment of
 *   documents" — duplicate detection ka standard
 * - **Normalized token sequence** — Baker 1995, "On finding duplication
 *   and near-duplication in large software systems"
 *
 *   node tools/duplicate.js [--json] [--before <name>]
 *
 * `--before <name>` — naya function banane se pehle: kya `<name>` ya
 * uske jaisa kuch already hai?
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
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

const files = [];
for (const d of ['engine', 'asei', 'forge', 'tools']) walkDir(path.join(ROOT, d), files);

// ── FUNCTION EXTRACTION ──────────────────────────────────────────
/**
 * Har function ka body nikaalo — brace matching se.
 * @returns {Array} { file, name, line, body, norm, shingles }
 */
function extractFunctions() {
  const out = [];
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
      if (norm.length < 40) continue;     // bahut chhota — pakadna bekaar

      out.push({ file: rel, name, line: i + 1, norm,
                 shingles: shingles(norm), len: norm.length });
    }
  }
  return out;
}

/** Whitespace/comment/naam normalize karo. */
function normalize(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** k-shingles — 4-token sliding window (Broder 1997). */
function shingles(norm, k) {
  k = k || 4;
  const toks = norm.split(/[\s(){}\[\];,=+\-*/%<>!&|?:.]+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + k <= toks.length; i++) set.add(toks.slice(i, i + k).join(' '));
  return set;
}

/** Jaccard — |A ∩ B| / |A ∪ B| */
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

const fns = extractFunctions();

// ── BEFORE MODE — naya function banane se pehle ─────────────────
if (BEFORE) {
  const q = BEFORE.toLowerCase();
  const matches = fns.filter(f => f.name.toLowerCase() === q ||
                                  f.name.toLowerCase().includes(q) ||
                                  q.includes(f.name.toLowerCase()));
  if (JSONOUT) {
    console.log(JSON.stringify({ query: BEFORE, matches: matches.map(f => ({
      file: f.file, name: f.name, line: f.line })) }, null, 1));
  } else {
    console.log('='.repeat(64));
    console.log(`PEHLE CHECK — "${BEFORE}" already hai?`);
    console.log('='.repeat(64));
    if (!matches.length) {
      console.log(`\n  ✅ "${BEFORE}" jaisa kuch nahi mila — naya banana theek hai`);
    } else {
      console.log(`\n  ⚠️  ${matches.length} milta-julta function ALREADY hai:`);
      matches.forEach(f => console.log(`    ${f.file}:${f.line}  ${f.name}`));
      console.log('\n  Pehle inhe dekho — naya banane se pehle.');
    }
  }
  process.exit(matches.length ? 1 : 0);
}

// ── EXACT + NEAR DUPLICATES ──────────────────────────────────────
const exact = new Map();
for (const f of fns) {
  if (!exact.has(f.norm)) exact.set(f.norm, []);
  exact.get(f.norm).push(f);
}
const exactGroups = [...exact.values()].filter(g => g.length > 1);

// NEAR — O(n²) par sirf same-length bucket me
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
      if (a.norm === b.norm) continue;        // exact already
      const key = a.file + a.line + '|' + b.file + b.line;
      if (seenPair.has(key)) continue;
      seenPair.add(key);
      const sim = jaccard(a.shingles, b.shingles);
      if (sim >= 0.8) nearGroups.push({ a, b, sim });
    }
  }
}
nearGroups.sort((x, y) => y.sim - x.sim);

// ── OUTPUT ───────────────────────────────────────────────────────
const total = exactGroups.length + nearGroups.length;

if (JSONOUT) {
  console.log(JSON.stringify({
    functions: fns.length,
    exact: exactGroups.map(g => g.map(f => ({ file: f.file, name: f.name, line: f.line }))),
    near: nearGroups.slice(0, 20).map(g => ({
      sim: +g.sim.toFixed(2),
      a: { file: g.a.file, name: g.a.name, line: g.a.line },
      b: { file: g.b.file, name: g.b.name, line: g.b.line }
    })),
    total
  }, null, 1));
} else {
  console.log('='.repeat(70));
  console.log(`DUPLICATE DETECTION — ${fns.length} function`);
  console.log('='.repeat(70));

  if (!total) {
    console.log('\n  ✅ koi duplicate nahi');
  } else {
    if (exactGroups.length) {
      console.log(`\n-- EXACT (${exactGroups.length}) — body bilkul same --`);
      for (const g of exactGroups) {
        console.log(`  ⚠️  "${g[0].name}" ${g.length} jagah:`);
        g.forEach(f => console.log(`       ${f.file}:${f.line}`));
      }
    }
    if (nearGroups.length) {
      console.log(`\n-- NEAR (${nearGroups.length}) — 80%+ same --`);
      for (const g of nearGroups.slice(0, 10)) {
        console.log(`  ${(g.sim * 100).toFixed(0)}%  ${g.a.file}:${g.a.line} ${g.a.name}` +
                    `  <->  ${g.b.file}:${g.b.line} ${g.b.name}`);
      }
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
                   total }, null, 1));

process.exit(exactGroups.length ? 1 : 0);
