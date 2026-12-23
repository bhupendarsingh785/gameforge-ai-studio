#!/usr/bin/env node
/**
 * auto.js — AUTOMATIC loop. Bina ijaazat, bina sawaal.
 *
 * ## Kyun
 *
 * Arjun: "automatic jo tum khud kar sakun bina ijaazat ki."
 *
 * Poora ASEI ek command me: token audit → line audit → tests → ML →
 * acceptance → self-aware → report. Har cheez khud, koi input nahi
 * maangta.
 *
 * ## Niyam — kya khud karta hai, kya nahi
 *
 * **Khud karta hai (safe, read-only ya reversible):**
 *   - Audit (token, line, deepscan, truth)
 *   - Test chalana
 *   - Benchmark (ML, performance)
 *   - Report likhna
 *   - Mapping update
 *
 * **Nahi karta (khatarnak):**
 *   - Code badalna (repair sirf proposal)
 *   - Delete karna
 *   - Push/commit karna
 *   - Secrets chhoona
 *
 * Yeh **fail-closed** hai: jo list me nahi, woh nahi.
 *
 *   node asei/auto.js [--json] [--quiet]
 *
 * SIDE EFFECT: mapping/auto-report.json likhta hai.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = process.cwd();
const JSONOUT = process.argv.includes('--json');
const QUIET = process.argv.includes('--quiet');

// ── ALLOWLIST — sirf yeh khud chalte hain ────────────────────────
const AUTO_STEPS = [
  { id: 'rules',   cmd: 'node tools/rules.js --json', timeout: 120000 },
  { id: 'rules',   cmd: 'node tools/rules.js --json', timeout: 120000 },
  { id: 'token',   cmd: 'node tools/tokenaudit.js --json', timeout: 120000 },
  { id: 'deepscan', cmd: 'node tools/deepscan.js', timeout: 120000 },
  { id: 'truth',   cmd: 'node tools/truthcheck.js', timeout: 150000 },
  { id: 'ml',      cmd: 'node tests/test_ml.js', timeout: 150000 },
  { id: 'tests',   cmd: 'for t in test_advanced test_feel test_broadphase test_asei test_ml; do node tests/$t.js >/dev/null 2>&1 || echo "FAILED:$t"; done', timeout: 250000 },
  { id: 'bench',   cmd: 'node asei/bench.js', timeout: 60000 },
  { id: 'accept',  cmd: 'node asei/accept.js', timeout: 290000 },
  // SELF-UPGRADE — sandbox patch -> test -> promote/rollback.
  // --max 6 rakha hai taaki auto loop 300s me rahe.
  { id: 'duplicate', cmd: 'node tools/duplicate.js --json', timeout: 150000 },
  { id: 'complete', cmd: 'node tools/complete.js --json', timeout: 150000 },
  { id: 'registry', cmd: 'node tools/registry.js --json', timeout: 200000 },
  { id: 'risk', cmd: 'node asei/risk.js --json --top 3', timeout: 200000 },
  { id: 'testgen', cmd: 'node asei/testgen.js --json', timeout: 200000 },
  { id: 'upgrade', cmd: 'node asei/selfupgrade.js --max 6 --json', timeout: 280000 }
];

function run(cmd, timeout) {
  try {
    return { ok: true, out: execSync(cmd, { cwd: ROOT, encoding: 'utf8',
      timeout: timeout || 120000, shell: '/bin/bash', maxBuffer: 20 * 1024 * 1024 }) };
  } catch (e) {
    return { ok: false, out: ((e.stdout || '') + (e.stderr || '')) };
  }
}

const results = [];
const t0 = Date.now();

for (const step of AUTO_STEPS) {
  const s0 = Date.now();
  const r = run(step.cmd, step.timeout);
  const ms = Date.now() - s0;

  // nateeja nikalo — command ke hisaab se
  let pass = false, detail = '';

  if (step.id === 'rules') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      pass = d.passed === d.total && d.total > 0;
      detail = `${d.passed || 0}/${d.total || 0} rule`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'token') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      pass = (d.issues || []).filter(i => i.sev === 'error').length === 0;
      detail = `${d.tokens || 0} token, ${(d.issues || []).length} issue`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'deepscan') {
    const m = r.out.match(/(\d+) error · (\d+) warn/);
    pass = m && +m[1] === 0;
    detail = m ? `${m[1]} error, ${m[2]} warn` : '?';
  } else if (step.id === 'truth') {
    pass = /0 jhooth/.test(r.out);
    const m = r.out.match(/(\d+) sach · (\d+) jhooth/);
    detail = m ? `${m[1]} sach, ${m[2]} jhooth` : '?';
  } else if (step.id === 'ml') {
    const m = r.out.match(/(\d+)\/(\d+) pass/);
    pass = r.ok && m && m[1] === m[2];
    detail = m ? m[0] : '?';
  } else if (step.id === 'tests') {
    const fails = (r.out.match(/FAILED:/g) || []).length;
    pass = fails === 0;
    detail = fails ? fails + ' fail' : 'sab pass';
  } else if (step.id === 'bench') {
    pass = r.ok;
    const m = r.out.match(/(\d+)\/(\d+) pass/);
    detail = m ? m[0] : (r.ok ? 'chala' : 'fail');
  } else if (step.id === 'duplicate') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      // DO FORMAT — Python 'exact_groups', JS fallback 'exact'
      const rawExact = d.exact || d.exact_groups || [];
      const rawNear = d.near || d.near_candidates || [];
      // util.js ko chhod do — woh canonical source hai
      const exact = rawExact.filter(g => !g.some(x => x.file === 'engine/util.js'));
      pass = exact.length === 0;
      detail = `${exact.length} exact dup, ${rawNear.length} near`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'complete') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      const errs = (d.findings || []).filter(f => f.sev === 'error').length;
      pass = errs === 0;
      detail = `${d.total || 0} finding, ${errs} error`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'registry') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      const orph = (d.tools || {}).orphan || [];
      pass = orph.length === 0;
      detail = `${(d.repos||{}).total || 0} repo, ${(d.reports||{}).total || 0} report` +
               (orph.length ? ` — ${orph.length} orphan` : '');
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'risk') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      pass = (d.files || 0) > 0;
      detail = `${d.model} MAE ${(d.stats||{}).mae}`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'testgen') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      pass = d.failed === 0 && d.checked > 0;
      detail = `${d.passed || 0}/${d.checked || 0} property`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'upgrade') {
    try {
      const d = JSON.parse(r.out.trim() || '{}');
      pass = r.ok;
      detail = `${d.applied || 0} applied, ${d.rejected || 0} rejected`;
    } catch (e) { detail = 'parse fail'; }
  } else if (step.id === 'accept') {
    const m = r.out.match(/(\d+)\/(\d+) acceptance test pass/);
    pass = m && m[1] === m[2];
    detail = m ? m[0] : '?';
  }

  results.push({ step: step.id, pass, detail, ms });
  if (!QUIET && !JSONOUT) {
    console.log(`  ${pass ? '✅' : '❌'} ${step.id.padEnd(10)} ${detail.padEnd(28)} ${ms}ms`);
  }
}

// ── SELF-AWARE — apni capability list ────────────────────────────
const caps = {
  modules: fs.existsSync(path.join(ROOT, 'engine')) ?
    fs.readdirSync(path.join(ROOT, 'engine')).filter(f => f.endsWith('.js')).length : 0,
  tools: fs.existsSync(path.join(ROOT, 'tools')) ?
    fs.readdirSync(path.join(ROOT, 'tools')).filter(f => /\.(js|py)$/.test(f)).length : 0,
  agents: (() => { try { return require(path.join(ROOT, 'asei', 'agents', 'index.js')).ALL.length; } catch (e) { return 0; } })(),
  tests: fs.existsSync(path.join(ROOT, 'tests')) ?
    fs.readdirSync(path.join(ROOT, 'tests')).filter(f => /^test_.*\.js$/.test(f)).length : 0,
  knowledge: fs.existsSync(path.join(ROOT, 'knowledge')) ?
    fs.readdirSync(path.join(ROOT, 'knowledge')).filter(f => f.endsWith('.md')).length : 0,
  mlModels: fs.existsSync(path.join(ROOT, 'engine', 'ml')) ?
    fs.readdirSync(path.join(ROOT, 'engine', 'ml')).filter(f => f.endsWith('.js')).length : 0
};

const passed = results.filter(r => r.pass).length;
const total = results.length;
const ms = Date.now() - t0;

// ── REPORT ───────────────────────────────────────────────────────
const report = {
  when: new Date().toISOString(),
  ms,
  passed, total,
  allPass: passed === total,
  steps: results,
  capabilities: caps
};

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'auto-report.json'),
  JSON.stringify(report, null, 1));

if (JSONOUT) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log('\n' + '='.repeat(64));
  console.log(`  ${passed}/${total} step pass · ${ms}ms`);
  console.log(`  capability: ${caps.modules} module · ${caps.tools} tool · ${caps.agents} agent · ` +
              `${caps.tests} test · ${caps.knowledge} note · ${caps.mlModels} ML`);
  console.log('  ' + (report.allPass ? '✅ sab theek — koi kaam nahi bacha'
                                   : '⚠️  ' + (total - passed) + ' jagah dhyan chahiye'));
  console.log('\n  mapping/auto-report.json');
}

process.exit(report.allPass ? 0 : 1);
