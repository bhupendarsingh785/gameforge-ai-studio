#!/usr/bin/env node
/**
 * astreport.js — AST se var/let ka poora report.
 *
 * `selfupgrade.js` ise AUTO-APPLY nahi karta (do baar production toda
 * tha). Yeh tool sirf batata hai ki kaun sa variable const ho sakta hai.
 *
 *   node asei/astreport.js <file> [--apply]
 *
 * SIDE EFFECT: mapping/ me kuch nahi likhta (sirf --apply par target file).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const AST = require(path.join(process.cwd(), 'engine', 'ast.js'));

const file = process.argv[2];
const APPLY = process.argv.includes('--apply');
if (!file || !fs.existsSync(file)) {
  console.log('usage: node asei/astreport.js <file> [--apply]');
  process.exit(1);
}

const src = fs.readFileSync(file, 'utf8');
const vars = AST.analyzeFile(src);
const safe = vars.filter(v => v.safeToConst);
const unsafe = vars.filter(v => !v.safeToConst);

console.log('='.repeat(60));
console.log(`AST REPORT — ${file}`);
console.log('='.repeat(60));
console.log(`  ${vars.length} var/let · ${safe.length} safe · ${unsafe.length} unsafe\n`);

if (unsafe.length) {
  console.log('  -- UNSAFE (reassign hote hain, const NAHI ho sakte) --');
  unsafe.slice(0, 15).forEach(v =>
    console.log(`    line ${v.line}  ${v.name} (${v.kind}, ${v.scopeKind})`));
  if (unsafe.length > 15) console.log(`    ... ${unsafe.length - 15} more`);
}

if (APPLY && safe.length) {
  const byLine = new Map();
  for (const v of safe) {
    if (!byLine.has(v.line)) byLine.set(v.line, []);
    byLine.get(v.line).push(v.name);
  }
  const lines = src.split('\n');
  let applied = 0, skipped = 0;
  for (const [ln, names] of byLine) {
    const idx = ln - 1;
    if (idx < 0 || idx >= lines.length) continue;
    const line = lines[idx];
    const m = line.match(/^(\s*)(var|let)\s/);
    if (!m) { skipped++; continue; }
    const declPart = line.slice(m[0].length);
    const declNames = [];
    const nr = /(?:^|,)\s*([A-Za-z_$][\w$]*)\s*=/g;
    let nm;
    while ((nm = nr.exec(declPart)) !== null) declNames.push(nm[1]);
    if (!declNames.length) { skipped++; continue; }
    // SAARE naam safe hone chahiye
    if (!declNames.every(n => names.includes(n))) { skipped++; continue; }
    lines[idx] = line.replace(/^(\s*)(var|let)\s/, '$1const ');
    applied++;
  }
  fs.writeFileSync(file, lines.join('\n'));
  console.log(`\n  ✅ applied: ${applied} line (${skipped} chhodi — unsafe naam)`);
  console.log('  ⚠️  TEST CHALAO: node tests/test_modules.js');
} else if (safe.length) {
  console.log(`\n  ${safe.length} safe. Apply karne ke liye: --apply`);
}
