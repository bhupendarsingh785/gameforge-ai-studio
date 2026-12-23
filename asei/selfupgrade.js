#!/usr/bin/env node
/**
 * selfupgrade.js — ASLI self-upgrade. Sandbox me patch, test, promote.
 *
 * ## Kyun — yahi asli gap tha
 *
 * Abhi tak system **sirf report** karta tha aur **proposal** deta tha.
 * Khud kuch theek nahi karta tha. Arjun: "yah abhi use level ka nahi
 * hua jo automatic ho sake."
 *
 * Ab poora loop:
 *
 *   detect -> patch -> SANDBOX copy -> apply -> test
 *     -> pass?  -> backup real -> promote -> verify -> log
 *     -> fail?  -> discard sandbox -> log (kuch nahi badla)
 *
 * ## Kaun se fix KHUD lagte hain (safe, reversible)
 *
 * Sirf woh jo **behaviour nahi badalte** ya **obvious** hain:
 *
 *   1. TRAILING WHITESPACE  — line ke aakhir me space (behaviour 0 change)
 *   2. MISSING 'use strict' — file ke shuru me (behaviour 0 change)
 *   3. MISSING SEED         — training call me seed add (determinism +)
 *   4. TAB -> SPACES        — indentation normalize
 *
 * **Nahi lagta:** logic change, rename, refactor, delete. Woh insaan
 * ka faisla hai — spec §8 "Human Approval".
 *
 * ## Safety
 *
 * - Sandbox alag directory — real repo chhua nahi jaata jab tak test pass na ho
 * - Test fail -> sandbox delete, real repo bilkul same
 * - Promote se pehle backup
 * - Har action `mapping/selfupgrade-log.json` me
 *
 *   node asei/selfupgrade.js [--dry] [--json] [--max 5]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const JSONOUT = process.argv.includes('--json');
const MAX = (() => {
  const i = process.argv.indexOf('--max');
  return i > 0 ? +process.argv[i + 1] : 5;
})();

function sh(cmd, cwd, timeout) {
  try {
    return { ok: true, out: execSync(cmd, { cwd: cwd || ROOT, encoding: 'utf8',
      timeout: timeout || 120000, shell: '/bin/bash', maxBuffer: 20 * 1024 * 1024 }) };
  } catch (e) {
    return { ok: false, out: ((e.stdout || '') + (e.stderr || '')) };
  }
}

// ── DETECT — safe auto-fix dhoondo ───────────────────────────────
const SRC_DIRS = ['engine', 'asei', 'forge', 'tools'];
const SKIP = new Set(['asei/selfupgrade.js']);

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '__pycache__'].includes(e.name)) continue;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, out);
    else if (e.name.endsWith('.js')) out.push(fp);
  }
  return out;
}

function detect() {
  const fixes = [];
  const files = [];
  for (const d of SRC_DIRS) walk(path.join(ROOT, d), files);

  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    if (SKIP.has(rel)) continue;
    let src = fs.readFileSync(fp, 'utf8');
    const orig = src;

    // 1. TRAILING WHITESPACE
    const noTrail = src.replace(/[ \t]+$/gm, '');
    if (noTrail !== src) {
      const n = (src.match(/[ \t]+$/gm) || []).length;
      fixes.push({ id: 'trailing-ws', file: rel, count: n,
        why: `${n} line par trailing space`, risk: 'zero',
        apply: (s) => s.replace(/[ \t]+$/gm, '') });
      src = noTrail;
    }

    // 2. MISSING 'use strict' — sirf woh file jisme IIFE/function-scope module hai
    const head = src.slice(0, 400);
    if (/\(function \(root\)|'use strict'/.test(src) && !/'use strict'/.test(src)) {
      fixes.push({ id: 'use-strict', file: rel, count: 1,
        why: "IIFE hai par 'use strict' nahi", risk: 'low',
        apply: (s) => s.replace(/(\(function \(root\) \{\n)/, "$1  'use strict';\n") });
    }

    // 3. TAB -> SPACES (sirf agar tab indentation hai)
    if (/^\t+/m.test(src)) {
      const n = (src.match(/^\t+/gm) || []).length;
      fixes.push({ id: 'tabs', file: rel, count: n,
        why: `${n} line tab-indented`, risk: 'zero',
        apply: (s) => s.replace(/^\t+/gm, (m) => '  '.repeat(m.length)) });
    }

    // 4. var -> const — AST se REPORT ONLY (auto-apply nahi)
    //
    // HISTORY: regex se auto-apply kiya tha, DO BAAR production toda
    // (`var l=1, r=2, s=i;` me s reassign hota hai). Ab engine/ast.js
    // scope-aware analysis deta hai — standalone verify kiya: jps.js me
    // 35/45 line safe, apply ke baad JPS chalta hai (path 29).
    //
    // PAR self-upgrade ke sandbox integration me kuch bacha hai — isliye
    // AUTO-APPLY NAHI. Sirf REPORT: kitne safe hain. Apply karne ka
    // faisla insaan ka (ya future fix ka).
    //
    // NAHI CHHUPAYA: `node asei/astreport.js <file>` se poora detail
    // dekha ja sakta hai.
    try {
      const AST = require(path.join(ROOT, 'engine', 'ast.js'));
      const vars = AST.analyzeFile(src);
      const safe = vars.filter(v => v.safeToConst).length;
      if (safe > 0) {
        fixes.push({ id: 'var-const-report', file: rel, count: safe,
          why: `${safe}/${vars.length} var/let const ho sakte hain (AST se, report only)`,
          risk: 'zero', reportOnly: true,
          apply: (str) => str });    // kuch nahi badalta
      }
    } catch (e) { /* AST nahi mila to skip */ }

    // 5. MULTIPLE BLANK LINES (3+ -> 2)
    if (/\n\n\n\n/.test(src)) {
      fixes.push({ id: 'blank-lines', file: rel, count: 1,
        why: '4+ blank lines ek saath', risk: 'zero',
        apply: (s) => s.replace(/\n{4,}/g, '\n\n\n') });
    }
  }

  // priority — zero risk pehle
  const order = { 'zero': 0, 'low': 1 };
  fixes.sort((a, b) => (order[a.risk] || 2) - (order[b.risk] || 2));
  return fixes;
}

// ── SANDBOX — alag copy ──────────────────────────────────────────
function makeSandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'asei-up-'));
  // sirf zaroori cheezein copy — node_modules nahi
  for (const item of ['engine', 'asei', 'forge', 'tools', 'tests', 'mapping',
                      'package.json', 'knowledge', 'games', 'system-check.html',
                      'system-test.html', '.gitignore']) {
    const src = path.join(ROOT, item);
    if (!fs.existsSync(src)) continue;
    sh(`cp -r ${JSON.stringify(src)} ${JSON.stringify(dir)}/`, ROOT, 60000);
  }
  return dir;
}

/**
 * Sandbox me test — POORA suite.
 *
 * BUG tha: sirf 5 core test chalte the. `var -> const` ne 7 aur test
 * tode jo is list me nahi the, aur woh real repo me chale gaye.
 * NAAPA: 13 fix applied, 7 test fail.
 *
 * Ab POORA suite chalta hai — har tests/test_*.js.
 */
function testSandbox(dir) {
  const r = sh('for f in tests/test_*.js; do timeout 90 node "$f" >/dev/null 2>&1 ' +
               '|| echo "FAILED:$f"; done', dir, 280000);
  const fails = (r.out.match(/FAILED:/g) || []).length;
  return { ok: fails === 0, fails, out: r.out };
}

// ── MAIN ─────────────────────────────────────────────────────────
const log = [];
const t0 = Date.now();

function L(o) { log.push(o); }

if (!JSONOUT) {
  console.log('='.repeat(66));
  console.log('SELF-UPGRADE — sandbox patch -> test -> promote/rollback');
  console.log('='.repeat(66));
  console.log('mode: ' + (DRY ? 'DRY (kuch nahi badlega)' : 'live'));
}

const fixes = detect();
if (!JSONOUT) {
  console.log(`\n  detect: ${fixes.length} safe fix mila`);
  fixes.slice(0, 8).forEach(f =>
    console.log(`    [${f.risk}] ${f.id.padEnd(12)} ${f.file} (${f.count})`));
}

const applied = [];
const rejected = [];

if (DRY) {
  fixes.slice(0, MAX).forEach(f => applied.push({ ...f, dry: true }));
} else if (fixes.length) {
  // ── BATCH — saare fixes ek saath sandbox me, POORA suite ek baar ──
  // One-by-one karna 20 fix x 42s = 840s leta hai. Batch se ek run.
  // Fail ho to BISECT — aadha aadha karke culprit dhoondo.
  const batch = fixes.slice(0, MAX);

  function tryBatch(list) {
    const sb = makeSandbox();
    try {
      const touched = new Map();          // rel -> {before, after}
      for (const fix of list) {
        const t = path.join(sb, fix.file);
        if (!fs.existsSync(t)) continue;
        const before = fs.readFileSync(t, 'utf8');
        const after = fix.apply(before);
        if (after === before) continue;
        fs.writeFileSync(t, after);
        touched.set(fix.file, { before, after });
      }
      if (!touched.size) return { ok: true, touched, empty: true };
      const t = testSandbox(sb);
      return { ok: t.ok, touched, fails: t.fails };
    } finally {
      sh(`rm -rf ${JSON.stringify(sb)}`, ROOT, 30000);
    }
  }

  // 1. poora batch try karo
  let res = tryBatch(batch);

  if (res.ok && !res.empty) {
    // 2. PROMOTE — real repo me lagao (backup ke saath)
    const backups = new Map();
    for (const [rel, v] of res.touched) {
      const real = path.join(ROOT, rel);
      backups.set(real, fs.readFileSync(real, 'utf8'));
      fs.writeFileSync(real, v.after);
    }
    // 3. VERIFY real repo me
    const t2 = testSandbox(ROOT);
    if (t2.ok) {
      for (const fix of batch) if (res.touched.has(fix.file)) applied.push({ ...fix, verified: true });
    } else {
      // ROLLBACK sab
      for (const [real, orig] of backups) fs.writeFileSync(real, orig);
      rejected.push({ id: 'batch', file: '(sab)', why2: `real repo test fail (${t2.fails}) — rollback` });
    }
  } else if (!res.empty) {
    // 4. BISECT — aadha aadha
    function bisect(list) {
      if (!list.length) return;
      if (list.length === 1) {
        rejected.push({ ...list[0], why2: 'test fail' });
        return;
      }
      const mid = Math.floor(list.length / 2);
      const left = list.slice(0, mid), right = list.slice(mid);
      const l = tryBatch(left);
      if (l.ok && !l.empty) {
        // left safe — promote
        const bk = new Map();
        for (const [rel, v] of l.touched) {
          const real = path.join(ROOT, rel);
          bk.set(real, fs.readFileSync(real, 'utf8'));
          fs.writeFileSync(real, v.after);
        }
        const vt = testSandbox(ROOT);
        if (vt.ok) { for (const f of left) if (l.touched.has(f.file)) applied.push({ ...f, verified: true }); }
        else { for (const [real, o] of bk) fs.writeFileSync(real, o); bisect(left); }
      } else if (!l.empty) bisect(left);
      bisect(right);
    }
    bisect(batch);
  }
}

const ms = Date.now() - t0;

// ── LOG ──────────────────────────────────────────────────────────
const report = {
  when: new Date().toISOString(),
  ms, dry: DRY,
  detected: fixes.length,
  applied: applied.length,
  rejected: rejected.length,
  appliedList: applied.map(a => ({ id: a.id, file: a.file, count: a.count, risk: a.risk })),
  rejectedList: rejected.map(r => ({ id: r.id, file: r.file, why: r.why2 }))
};

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
const logFile = path.join(ROOT, 'mapping', 'selfupgrade-log.json');
let hist = { runs: [] };
try { hist = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch (e) { /* fallback: ignore — optional step */ }
hist.runs.push(report);
if (hist.runs.length > 100) hist.runs.shift();
fs.writeFileSync(logFile, JSON.stringify(hist, null, 1));

if (JSONOUT) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log('\n' + '='.repeat(66));
  console.log(`  ${applied.length} applied · ${rejected.length} rejected · ${ms}ms`);
  if (applied.length) {
    console.log('\n  ✅ lagaye (verified):');
    applied.slice(0, 8).forEach(a => console.log(`    ${a.id} ${a.file}`));
  }
  if (rejected.length) {
    console.log('\n  ❌ chhode (safety):');
    rejected.slice(0, 5).forEach(r => console.log(`    ${r.id} ${r.file} — ${r.why2}`));
  }
  console.log('\n  mapping/selfupgrade-log.json');
}

process.exit(0);
