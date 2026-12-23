#!/usr/bin/env node
/**
 * complete.js — adhura code dhoondo.
 *
 * ## Kyun
 *
 * Arjun: "koi code adhura to nahin hai, ya file ya line, adhuri to nahin"
 *
 * "Adhura" ke 7 roop hote hain — aur har ek alag tarike se pakadna padta
 * hai:
 *
 *   1. **EMPTY BODY**       — `function f() {}` — kuch karta hi nahi
 *   2. **STUB RETURN**      — `return null;` bina logic ke
 *   3. **TODO/FIXME**       — likha hai par kiya nahi
 *   4. **DEAD CODE**        — comment me pada code
 *   5. **UNUSED EXPORT**    — export hua par kahin use nahi
 *   6. **NO TEST**          — module ka koi test nahi
 *   7. **SWALLOWED ERROR**  — catch khaali, koi reason nahi — error chhup gaya
 *
 *   node tools/complete.js [--json]
 *
 * SIDE EFFECT: mapping/complete.json likhta hai.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const JSONOUT = process.argv.includes('--json');

function walk(dir, out, ext) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '__pycache__'].includes(e.name)) continue;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, out, ext);
    else if (e.name.endsWith(ext)) out.push(fp);
  }
  return out;
}

const jsFiles = [];
for (const d of ['engine', 'asei', 'forge', 'tools']) walk(path.join(ROOT, d), jsFiles, '.js');

const findings = [];
function F(kind, file, line, msg, sev) {
  findings.push({ kind, file, line, msg, sev: sev || 'warn' });
}

// ── 1. EMPTY BODY ────────────────────────────────────────────────
for (const fp of jsFiles) {
  const rel = path.relative(ROOT, fp);
  if (rel === 'tools/complete.js') continue;
  const src = fs.readFileSync(fp, 'utf8');
  const lines = src.split('\n');

  // function f() {} ya f = function() {}
  // COMMENT lines skip karo — docstring me likha example "code" nahi hai.
  const emptyRe = /(?:function\s+\w+\s*\([^)]*\)|\([^)]*\)\s*=>|\w+\s*=\s*function\s*\([^)]*\))\s*\{\s*\}/g;
  let m;
  while ((m = emptyRe.exec(src)) !== null) {
    const lineNo = src.slice(0, m.index).split('\n').length;
    const lineText = lines[lineNo - 1] || '';
    if (/^\s*(\/\/|\*|\/\*)/.test(lineText)) continue;   // comment
    F('EMPTY_BODY', rel, lineNo, m[0].slice(0, 50), 'warn');
  }

  // ── 2. STUB RETURN — function me sirf return hai ─────────────
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const fm = l.match(/^\s*(?:function\s+(\w+)|(\w+)\s*:\s*function)/);
    if (!fm) continue;
    // agle 4 line dekho — kya sirf return hai?
    const body = lines.slice(i + 1, i + 5).join(' ').trim();
    if (/^\{\s*return\s+(null|undefined|0|false|\[\]|\{\})\s*;?\s*\}/.test(body) ||
        /^return\s+(null|undefined)\s*;?\s*\}\s*$/.test(body)) {
      F('STUB_RETURN', rel, i + 1, (fm[1] || fm[2]) + ' sirf constant return', 'warn');
    }
  }

  // ── 3. TODO / FIXME ─────────────────────────────────────────
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // TODO marker — UPPERCASE chahiye ya colon ke saath.
    // BUG: `/HACK/i` ne "**hack** tha" (shabd) ko TODO samajh liya.
    if (/\/\/\s*(TODO|FIXME|XXX|HACK)\b/.test(l) ||
        /\*\s*(TODO|FIXME|XXX|HACK)\b/.test(l) ||
        /\/\/\s*(todo|fixme|xxx|hack)\s*:/i.test(l)) {
      F('TODO', rel, i + 1, l.trim().slice(0, 60), 'info');
    }
  }

  // ── 4. DEAD CODE — comment me pada code ─────────────────────
  let inBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\/\*/.test(l)) inBlock = true;
    if (inBlock) {
      // comment ke andar statement jaisa kuch
      if (/^\s*\*?\s*(var|let|const|function|if|for|return)\s+\w/.test(l) &&
          !/^\s*\*\s*(var|let|const)\s+\w+\s*[-–—]/.test(l)) {
        F('DEAD_CODE', rel, i + 1, l.trim().slice(0, 50), 'info');
      }
      if (/\*\//.test(l)) inBlock = false;
    }
    // // var x = ... (commented out code)
    if (/^\s*\/\/\s*(var|let|const|function|return|if|for)\s+\w/.test(l)) {
      F('DEAD_CODE', rel, i + 1, l.trim().slice(0, 50), 'info');
    }
  }

  // ── 7. SWALLOWED ERROR ──────────────────────────────────────
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // SWALLOWED ERROR — par REASON likha ho to theek.
    // Convention: `catch (e) { /* fallback: <kyun> */ }`
    // Har catch ka ek kaaran hona chahiye. Bina kaaran = error chhup gaya.
    const catchEmpty = l.match(/catch\s*\([^)]*\)\s*\{\s*(\/\*[^*]*\*\/)?\s*\}/);
    if (catchEmpty) {
      if (!catchEmpty[1]) F('SWALLOWED_ERROR', rel, i + 1, 'catch khaali — koi reason nahi', 'warn');
      continue;
    }
    if (/catch\s*\([^)]*\)\s*\{\s*$/.test(l)) {
      const nxt = (lines[i + 1] || '').trim();
      if (nxt === '}') F('SWALLOWED_ERROR', rel, i + 1, 'catch khaali — koi reason nahi', 'warn');
    }
  }
}

// ── 5. UNUSED EXPORT ─────────────────────────────────────────────
const allSrc = jsFiles.map(f => ({ rel: path.relative(ROOT, f), src: fs.readFileSync(f, 'utf8') }));
const testSrc = [];
if (fs.existsSync(path.join(ROOT, 'tests'))) {
  for (const f of fs.readdirSync(path.join(ROOT, 'tests'))) {
    if (f.endsWith('.js')) testSrc.push(fs.readFileSync(path.join(ROOT, 'tests', f), 'utf8'));
  }
}
const allText = allSrc.map(a => a.src).join('\n') + '\n' + testSrc.join('\n');

for (const { rel, src } of allSrc) {
  if (rel === 'tools/complete.js') continue;
  // module.exports = { A, B, C }
  const mm = src.match(/module\.exports\s*=\s*\{([^}]+)\}/);
  if (!mm) continue;
  const names = mm[1].split(',').map(x => x.split(':')[0].trim()).filter(x => /^[A-Za-z_$]/.test(x));
  for (const n of names) {
    // kitni baar use hua (declaration ke alawa)?
    const re = new RegExp('\\b' + n + '\\b', 'g');
    const count = (allText.match(re) || []).length;
    if (count <= 2) {   // declaration + export
      F('UNUSED_EXPORT', rel, 0, n + ' export hua par use nahi (' + count + ' baar)', 'info');
    }
  }
}

// ── 6. NO TEST ───────────────────────────────────────────────────
const testedModules = new Set();
for (const t of testSrc) {
  // DYNAMIC require bhi gino — test_modules.js walk() karke sab load karta hai
  if (/walk\(|readdirSync.*engine|require\(fp\)/.test(t)) {
    // sab engine module tested maano
    for (const f of jsFiles) {
      const r = path.relative(ROOT, f);
      if (r.startsWith('engine/')) testedModules.add(r.replace(/\.js$/, ''));
    }
  }
  const reqs = t.match(/require\(['"]\.\.\/(engine[^'"]+)['"]\)/g) || [];
  for (const r of reqs) testedModules.add(r.replace(/require\(['"]\.\.\//, '').replace(/['"]\)/, ''));
}
for (const fp of jsFiles) {
  const rel = path.relative(ROOT, fp);
  if (!rel.startsWith('engine/')) continue;
  if (rel.startsWith('engine/ml/') && /bench|train/.test(rel)) continue;   // CLI
  const key = rel.replace(/\.js$/, '');
  if (!testedModules.has(key)) {
    F('NO_TEST', rel, 0, 'koi test is module ko require nahi karta', 'info');
  }
}

// ── SUMMARY ──────────────────────────────────────────────────────
const byKind = {};
for (const f of findings) byKind[f.kind] = (byKind[f.kind] || 0) + 1;

if (JSONOUT) {
  console.log(JSON.stringify({ files: jsFiles.length, total: findings.length, byKind, findings }, null, 1));
} else {
  console.log('='.repeat(70));
  console.log(`COMPLETENESS AUDIT — ${jsFiles.length} file`);
  console.log('='.repeat(70));
  if (!findings.length) {
    console.log('\n  ✅ koi adhura code nahi');
  } else {
    const order = ['EMPTY_BODY', 'STUB_RETURN', 'SWALLOWED_ERROR', 'TODO', 'DEAD_CODE', 'UNUSED_EXPORT', 'NO_TEST'];
    for (const k of order) {
      if (!byKind[k]) continue;
      const items = findings.filter(f => f.kind === k);
      console.log(`\n-- ${k} (${items.length}) --`);
      items.slice(0, 6).forEach(f =>
        console.log(`  ${f.file}${f.line ? ':' + f.line : ''}  ${f.msg}`));
      if (items.length > 6) console.log(`  ... ${items.length - 6} more`);
    }
  }
  console.log('\n' + '='.repeat(70));
  const errs = findings.filter(f => f.sev === 'error').length;
  console.log(`  ${errs} error · ${findings.filter(f => f.sev === 'warn').length} warn · ` +
              `${findings.filter(f => f.sev === 'info').length} info`);
}

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'complete.json'),
  JSON.stringify({ when: new Date().toISOString(), files: jsFiles.length, total: findings.length, byKind, findings }, null, 1));

process.exit(findings.filter(f => f.sev === 'error').length ? 1 : 0);
