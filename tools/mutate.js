#!/usr/bin/env node
/**
 * mutate.js — code ko jaan-boojh kar todo, dekho test pakadta hai kya.
 *
 * ## Kyun — 100/100 jhooth ho sakta hai
 *
 * Mere saare test pass the. Par iska matlab yeh nahi ki test **kuch pakadte
 * hain**. Agar main code me `>` ko `>=` kar doon aur test phir bhi pass ho
 * jaye — test bekaar hai.
 *
 * **Mutation testing** yahi naapta hai:
 *   1. Code me ek chhota badlav karo (mutant)
 *   2. Test chalao
 *   3. Test FAIL ho -> mutant "killed" (achha test)
 *   4. Test PASS ho -> mutant "survived" (kamzor test)
 *
 * **Mutation score = killed / total**
 *
 * Research: **DeMillo, Lipton, Sayward 1978** — "Hints on Test Data
 * Selection". **Jia & Harman 2011** — survey of mutation testing.
 *
 *   node tools/mutate.js [--file engine/ai/kalman.js] [--max 30]
 *
 * SIDE EFFECT: mapping/mutation.json + source file (restore ke saath).
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// DUPLICATE THA — 4 files me same. Ab util se.
const arg = require(path.join(__dirname, '..', 'engine', 'util.js')).argStr;
const ROOT = process.cwd();
const MAX = arg('--max', 25);

// mutation operators — asli badlav jo bug jaisa dikhta hai
const MUTATORS = [
  { name: '> -> >=', re: /([^<>=!])>([^=])/g, to: '$1>=$2' },
  { name: '< -> <=', re: /([^<>=!])<([^=])/g, to: '$1<=$2' },
  { name: '>= -> >', re: />=/g, to: '>' },
  { name: '<= -> <', re: /<=/g, to: '<' },
  { name: '=== -> !==', re: /===/g, to: '!==' },
  { name: '!== -> ===', re: /!==/g, to: '===' },
  { name: '+ -> -', re: /([\w)\]])\s*\+\s*([\w(\[])/g, to: '$1 - $2' },
  { name: '- -> +', re: /([\w)\]])\s*-\s*([\w(\[])/g, to: '$1 + $2' },
  { name: '* -> /', re: /([\w)\]])\s*\*\s*([\w(\[])/g, to: '$1 / $2' },
  { name: '&& -> ||', re: /&&/g, to: '||' },
  { name: '|| -> &&', re: /\|\|/g, to: '&&' },
  { name: 'true -> false', re: /\btrue\b/g, to: 'false' },
  { name: 'false -> true', re: /\bfalse\b/g, to: 'true' },
  { name: '0 -> 1', re: /(?<![\w.])0(?![\w.])/g, to: '1' },
  { name: '1 -> 0', re: /(?<![\w.])1(?![\w.])/g, to: '0' }
];

/** file -> uske test */
function testsFor(file) {
  const base = path.basename(file, '.js');
  const all = fs.readdirSync(path.join(ROOT, 'tests'))
    .filter(f => f.startsWith('test_') && f.endsWith('.js'));
  const hit = all.filter(t => {
    const src = fs.readFileSync(path.join(ROOT, 'tests', t), 'utf8');
    return src.includes(base) || src.includes(file);
  });
  return hit.length ? hit : all;
}

function runTests(list) {
  for (const t of list) {
    try {
      execSync(`node tests/${t}`, { cwd: ROOT, stdio: 'ignore', timeout: 60000 });
    } catch (e) {
      return false;               // test fail = mutant killed
    }
  }
  return true;                    // sab pass = mutant survived
}

// SAFETY NET — process kisi bhi wajah se mare to bhi file restore ho.
const _dirty = new Map();       // file -> original content
function restoreAll() {
  for (const [f, o] of _dirty) {
    try {
      fs.writeFileSync(f, o);
      fs.unlinkSync(f + '.mutbak');
    } catch (e) { /* fallback: ignore — optional step */ }
  }
  _dirty.clear();
}
process.on('exit', restoreAll);
process.on('SIGINT', () => { restoreAll(); process.exit(130); });
process.on('SIGTERM', () => { restoreAll(); process.exit(143); });
process.on('uncaughtException', (e) => { restoreAll(); console.error(e.message); process.exit(1); });

/**
 * LEFTOVER RESTORE — pichhle run me process SIGKILL se mara ho to file
 * mutated reh jaati hai (SIGKILL catch NAHI hota — koi handler nahi
 * chalta). Isliye: mutate se pehle `<file>.mutbak` likho, aur har run ke
 * SHURU me leftover `.mutbak` restore karo.
 */
function restoreLeftovers() {
  let n = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const fp = path.join(d, e.name);
      if (e.isDirectory()) { walk(fp); continue; }
      if (!e.name.endsWith('.mutbak')) continue;
      const orig = fp.slice(0, -'.mutbak'.length);
      try {
        fs.writeFileSync(orig, fs.readFileSync(fp));
        fs.unlinkSync(fp);
        n++;
        console.log(`  🔧 leftover restore: ${path.relative(ROOT, orig)}`);
      } catch (err) { /* fallback: ignore — optional step */ }
    }
  };
  walk(ROOT);
  return n;
}

const FILES = arg('--file', null)
  ? [arg('--file')]
  : ['engine/physics.js', 'engine/ai/kalman.js', 'engine/ai/posegraph.js',
     'engine/vision/ransac.js', 'engine/ai/planner.js', 'engine/ai/brain.js'];

console.log('='.repeat(66));
restoreLeftovers();
console.log('MUTATION TEST — code todo, dekho test pakadta hai kya');
console.log('='.repeat(66));

let totalMut = 0, killed = 0;
const survived = [];

for (const file of FILES) {
  const fp = path.join(ROOT, file);
  if (!fs.existsSync(fp)) { console.log(`\n${file}: nahi mila`); continue; }
  const orig = fs.readFileSync(fp, 'utf8');
  const tests = testsFor(file);

  // baseline — pehle confirm karo ki test pass hote hain
  if (!runTests(tests)) {
    console.log(`\n${file}: ⚠️  baseline fail — mutate nahi kar sakta`);
    continue;
  }

  console.log(`\n${file}  (${tests.length} test file)`);
  let fileMut = 0, fileKill = 0;

  outer:
  for (const m of MUTATORS) {
    // kitne match hain
    const matches = [...orig.matchAll(m.re)];
    if (!matches.length) continue;

    // har mutator se max 3 mutant
    for (let k = 0; k < Math.min(3, matches.length); k++) {
      // CAP PER FILE — pehle global cap tha, isliye aakhri files ko
      // koi mutant hi nahi milta tha (0/0 = bekaar naap).
      if (fileMut >= MAX) break outer;

      // COMMENT/STRING me mutate mat karo — woh test se pakde hi nahi
      // ja sakte (code nahi hai), sirf score giraate hain.
      if (inCommentOrString(orig, matches[k].index)) continue;

      // sirf k-th match ko badlo
      let idx = 0;
      const mutated = orig.replace(m.re, (mm, ...g) => {
        if (idx++ === k) return mm.replace(m.re, m.to);
        return mm;
      });
      if (mutated === orig) continue;

      // MUTANT LIKHO — par restore GUARANTEED hona chahiye.
      // BUG tha: agar runTests() timeout/throw kare to finally chalta,
      // par agar poora process timeout se maara jaye (audit me 280s limit)
      // to file MUTATED hi reh jaati thi. Background audit me physics.js
      // `<=` -> `<` mutated chhoot gaya tha aur manifest FAIL hua.
      // Fix: signal handlers + process exit par bhi restore.
      _dirty.set(fp, orig);
      // DISK backup — SIGKILL-proof (handlers nahi chalte SIGKILL par)
      fs.writeFileSync(fp + '.mutbak', orig);
      fs.writeFileSync(fp, mutated);
      let ok;
      try {
        ok = runTests(tests);
      } finally {
        fs.writeFileSync(fp, orig);
        try { fs.unlinkSync(fp + '.mutbak'); } catch (e) { /* fallback: ignore — optional step */ }
        _dirty.delete(fp);
        // dobara likho aur verify karo ki restore hua
        const back = fs.readFileSync(fp, 'utf8');
        if (back !== orig) {
          fs.writeFileSync(fp, orig);
          console.log(`  ⚠️  restore retry: ${file}`);
        }
      }

      fileMut++; totalMut++;
      if (!ok) { fileKill++; killed++; }
      else survived.push({ file, op: m.name, line: lineOf(orig, matches[k]) });
    }
  }

  const pct = fileMut ? Math.round(fileKill / fileMut * 100) : 0;
  console.log(`  ${fileKill}/${fileMut} killed  ${pct}%` + (pct >= 70 ? '  ✅' : '  ⚠️'));
}

/** kya yeh offset comment ya string ke andar hai? */
function inCommentOrString(src, off) {
  // line comment
  const ls = src.lastIndexOf('\n', off) + 1;
  const linePrefix = src.slice(ls, off);
  if (linePrefix.includes('//')) return true;
  // block comment
  const bc = src.lastIndexOf('/*', off);
  if (bc >= 0) {
    const be = src.indexOf('*/', bc);
    if (be < 0 || off < be) return true;
  }
  // string — quote ginti (approx)
  const before = src.slice(Math.max(0, off - 300), off);
  const sq = (before.match(/'/g) || []).length;
  const dq = (before.match(/"/g) || []).length;
  if (sq % 2 === 1 || dq % 2 === 1) return true;
  return false;
}

function lineOf(src, match) {
  if (!match) return 0;
  return src.slice(0, match.index).split('\n').length;
}

const pct = totalMut ? Math.round(killed / totalMut * 100) : 0;
console.log('\n' + '='.repeat(66));
console.log(`  ${killed}/${totalMut} mutant killed  =  MUTATION SCORE ${pct}%`);
if (survived.length) {
  console.log('\n  survived (kamzor test):');
  survived.slice(0, 12).forEach(s =>
    console.log(`    ⚠️  ${path.basename(s.file)}:${s.line}  ${s.op}`));
}
console.log('\n  ' + (pct >= 70 ? '✅ test theek pakadte hain' : '⚠️  test kamzor hain — aur assertion chahiye'));
fs.writeFileSync(path.join(ROOT, 'mapping', 'mutation.json'),
  JSON.stringify({ when: new Date().toISOString(), score: pct,
                   killed, total: totalMut, survived: survived.slice(0, 50) }, null, 1));
process.exit(pct >= 70 ? 0 : 1);
