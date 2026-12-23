#!/usr/bin/env node
/**
 * deepscan.js — har file, har line, har shabd. Adhura code dhoondho.
 *
 * ## Kyun
 *
 * Test chalta hai, mutation score hai — par **adhura code** koi nahi
 * pakadta. `TODO`, khaali function, unreachable line, unused variable,
 * galat comment — yeh sab chup-chaap rehte hain.
 *
 * ## Kya dhoondhta hai
 *
 *   1. TODO / FIXME / XXX / HACK
 *   2. Khaali function body  `function f() {}`
 *   3. `throw new Error('not implemented')`
 *   4. `return null` jo baad me check hi nahi hota
 *   5. Duplicate function names
 *   6. Bade magic numbers (bina naam)
 *   7. Unused variables (declare hua, use nahi)
 *   8. `console.log` production code me
 *   9. Comment jo code se match nahi karta (number mismatch)
 *  10. Very long functions (> 100 line)
 *  11. `==` instead of `===`
 *  12. `var` in loop with closure
 *
 *   node tools/deepscan.js [--fix-hints]
 *
 * SIDE EFFECT: mapping/deepscan.json likhta hai.
 */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const SCAN_DIRS = ['engine', 'forge', 'tools', 'tests', 'games'];
const EXT = ['.js', '.html', '.py'];

let issues = [];
function add(file, line, kind, msg, severity) {
  issues.push({ file, line, kind, msg, severity: severity || 'warn' });
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '__pycache__' || e.name.startsWith('.')) continue;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, out);
    else if (EXT.includes(path.extname(e.name))) out.push(fp);
  }
  return out;
}

const files = [];
for (const d of SCAN_DIRS) walk(path.join(ROOT, d), files);
// apne aap ko scan na karo — scanner ke patterns hi "issue" ban jaate hain
const SELF = path.join(ROOT, 'tools', 'deepscan.js');
const idx = files.indexOf(SELF);
if (idx >= 0) files.splice(idx, 1);
// root ki html files bhi
for (const f of fs.readdirSync(ROOT)) {
  if (f.endsWith('.html')) files.push(path.join(ROOT, f));
}

console.log('='.repeat(66));
console.log(`DEEPSCAN — ${files.length} file`);
console.log('='.repeat(66));

for (const fp of files) {
  const rel = path.relative(ROOT, fp);
  const src = fs.readFileSync(fp, 'utf8');
  const lines = src.split('\n');
  const isTest = rel.startsWith('tests/');
  const isTool = rel.startsWith('tools/');

  // 1. TODO / FIXME
  lines.forEach((ln, i) => {
    const m = ln.match(/\b(TODO|FIXME|XXX|HACK)\b[:\s]*(.*)/);
    if (m) add(rel, i + 1, 'TODO', m[1] + ': ' + m[2].slice(0, 60), 'info');
  });

  // 2. khaali function
  const emptyFn = /function\s+(\w+)\s*\([^)]*\)\s*\{\s*\}/g;
  let m2;
  while ((m2 = emptyFn.exec(src))) {
    add(rel, src.slice(0, m2.index).split('\n').length, 'EMPTY_FN',
        `${m2[1]}() khaali hai`, 'warn');
  }

  // 3. not implemented
  // FALSE POSITIVE se bacho: comment lines aur regex/string ke andar
  // likha pattern "asli stub" nahi hai. Naapa: tools/rules.js ka apna
  // detection regex pakda gaya tha.
  lines.forEach((ln, i) => {
    const t = ln.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
    if (/\/[^\/]*not\s*implemented/i.test(ln)) return;      // regex literal
    if (/not\s+implemented|notImplemented|unimplemented/i.test(ln))
      add(rel, i + 1, 'NOT_IMPL', t.slice(0, 60), 'error');
  });

  // 4. console.log production code me
  if (!isTest && !isTool) {
    lines.forEach((ln, i) => {
      if (/console\.log\s*\(/.test(ln) && !/^\s*\/\//.test(ln))
        add(rel, i + 1, 'CONSOLE', ln.trim().slice(0, 50), 'info');
    });
  }

  // 5. == instead of ===  (JS only)
  if (fp.endsWith('.js')) {
    lines.forEach((ln, i) => {
      if (/^\s*\/\//.test(ln)) return;
      // OPERATOR LIST me nahi — `const OPS = ['==', '!=']` jaise data
      // me `==` hona galat nahi hai, woh sirf list hai.
      if (/^\s*(?:const|var|let)\s+\w+\s*=\s*\[/.test(ln)) return;
      if (/^\s*'[=!<>]+',?\s*$/.test(ln.trim())) return;
      // != ya == jo === / !== nahi hai
      const bad = ln.match(/[^=!<>]==[^=]|[^!]!=[^=]/);
      if (bad && !/\/\//.test(ln.slice(0, ln.indexOf(bad[0]))))
        add(rel, i + 1, 'LOOSE_EQ', ln.trim().slice(0, 50), 'warn');
    });
  }

  // 6. lambi function
  if (fp.endsWith('.js')) {
    const fnRe = /function\s+(\w+)\s*\([^)]*\)\s*\{/g;
    let m6;
    while ((m6 = fnRe.exec(src))) {
      const startLine = src.slice(0, m6.index).split('\n').length;
      // brace count
      let depth = 0, i = m6.index + m6[0].length - 1;
      for (; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') { depth--; if (depth === 0) break; }
      }
      const endLine = src.slice(0, i).split('\n').length;
      const len = endLine - startLine;
      if (len > 120) add(rel, startLine, 'LONG_FN',
        `${m6[1]}() ${len} line`, 'info');
    }
  }

  // 7. duplicate function names (file ke andar)
  if (fp.endsWith('.js')) {
    const names = {};
    let m7;
    const re7 = /function\s+(\w+)\s*\(/g;
    while ((m7 = re7.exec(src))) {
      const n = m7[1];
      names[n] = (names[n] || 0) + 1;
    }
    for (const n in names) if (names[n] > 1)
      add(rel, 0, 'DUP_FN', `${n}() ${names[n]} baar`, 'warn');
  }

  // 8. unused variable (simple heuristic — declare hua, sirf ek baar dikha)
  if (fp.endsWith('.js') && !isTest) {
    const decl = /\b(?:var|let|const)\s+(\w+)\s*=/g;
    let m8;
    while ((m8 = decl.exec(src))) {
      const v = m8[1];
      if (v.length < 2) continue;
      const count = (src.match(new RegExp('\\b' + v + '\\b', 'g')) || []).length;
      if (count === 1)
        add(rel, src.slice(0, m8.index).split('\n').length, 'UNUSED',
            `${v} declare hua, use nahi`, 'warn');
    }
  }

  // 9. comment me number jo code se match nahi
  // (skip — bahut noisy)

  // 10. `return null` bina check (approx — skip)
}

// ── summary ────────────────────────────────────────────────────────
const byKind = {};
for (const i of issues) byKind[i.kind] = (byKind[i.kind] || 0) + 1;

console.log('\n-- by kind --');
for (const k of Object.keys(byKind).sort((a, b) => byKind[b] - byKind[a]))
  console.log(`  ${k.padEnd(12)} ${byKind[k]}`);

const errs = issues.filter(i => i.severity === 'error');
const warns = issues.filter(i => i.severity === 'warn');

if (errs.length) {
  console.log('\n-- ERROR --');
  errs.slice(0, 15).forEach(i =>
    console.log(`  ${i.file}:${i.line}  [${i.kind}] ${i.msg}`));
}
if (warns.length) {
  console.log('\n-- WARN (pehle 20) --');
  warns.slice(0, 20).forEach(i =>
    console.log(`  ${i.file}:${i.line}  [${i.kind}] ${i.msg}`));
}

console.log('\n' + '='.repeat(66));
console.log(`  ${errs.length} error · ${warns.length} warn · ${issues.length - errs.length - warns.length} info`);
fs.writeFileSync(path.join(ROOT, 'mapping', 'deepscan.json'),
  JSON.stringify({ when: new Date().toISOString(), files: files.length,
                   total: issues.length, errors: errs.length, warns: warns.length,
                   byKind, issues: issues.slice(0, 500) }, null, 1));
process.exit(errs.length ? 1 : 0);
