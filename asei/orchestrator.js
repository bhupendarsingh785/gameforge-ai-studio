#!/usr/bin/env node
/**
 * orchestrator.js — ASEI ka dimaag. Continuous self-improvement loop.
 *
 * ## Loop (doc §7)
 *
 *   Health Check -> Full Audit -> Find Weaknesses -> Deep Research
 *     -> Develop Solutions -> Sandbox -> Tests -> Independent Verify
 *     -> [pass?] -> no: Diagnose & Repair (back to Sandbox)
 *               -> yes: Backup & Version -> Deploy -> Monitor
 *     -> Decision & Learning Evaluation -> back to Health Check
 *
 * ## Sabse zaroori niyam
 *
 * **Verifier alag hai.** Jo agent likhta hai (repair) use verify nahi
 * karne dete. Verifier ka output hi final hai. Doc §6.
 *
 * **Sandbox pehle.** Koi badlav seedha production me nahi jaata. Doc §8.
 *
 *   node asei/orchestrator.js [--cycles 1] [--dry] [--json]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./safety.js');
const A = require('./agents/index.js');

const ROOT = process.cwd();
// DUPLICATE THA — 7 files me same. Ab util se.
const { argNum: arg, flag } = require(path.join(ROOT, 'engine', 'util.js'));

const CYCLES = arg('--cycles', 1);
const DRY = flag('--dry');

function save(f, o) {
  const p = path.join(ROOT, 'mapping', f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(o, null, 1));
}
function load(f, def) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'mapping', f), 'utf8')); }
  catch (e) { return def; }
}

// ── DECISION LOG — asei/decision.js se (DUPLICATE HATA DIYA) ─────
//
// PEHLE: orchestrator ka apna decide() tha jo asei-decisions.json me
// likhta tha, aur asei/decision.js ka record() bhi USI file me likhta
// tha. DO writer, ek file — data corrupt ho sakta tha.
//
// AB: ek hi jagah — asei/decision.js. Orchestrator usse import karta hai.
const DEC = require('./decision.js');

/** Decision likho — asei/decision.js ke through. */
function decide(action, why, predicted, confidence, meta) {
  return DEC.record(action, why, predicted, confidence, meta || {});
}

// ── LEARNED — sirf verified (spec §3) ────────────────────────────
/** Learning likho — sirf verified entries count hoti hain. */
function learn(text, verified, evidence) {
  const l = load('asei-learned.json', { items: [] });
  l.items.push({ when: new Date().toISOString(), text, verified: !!verified, evidence });
  if (l.items.length > 500) l.items.shift();
  save('asei-learned.json', l);
}

async function cycle(n) {
  const log = [];
  const t0 = Date.now();
  function step(name, data) {
    log.push({ step: name, ...data });
    if (!flag('--json')) {
      const mark = data.ok === false ? '❌' : data.ok === true ? '✅' : '•';
      const extra = data.detail ? '  ' + data.detail : '';
      console.log(`  ${mark} ${name.padEnd(22)}${extra}`);
    }
  }

  if (!flag('--json')) console.log(`\n── cycle ${n} ──`);

  // 1. HEALTH CHECK
  const health = { ok: true, detail: '' };
  try {
    const b = S.backup('cycle-' + n);
    health.detail = b.count + ' file';
  } catch (e) { health = { ok: false, detail: e.message }; }
  step('health check', health);

  // 2. FULL AUDIT — saare agents
  // DRY mode me bhaari agents (tester: fuzz+soak+mutation) skip karo —
  // warna ek cycle 300s+ le leta hai aur audit timeout ho jaata hai.
  const HEAVY = new Set(['tester']);
  const results = {};
  for (const ag of A.ALL) {
    if (ag.name === 'verifier') continue;      // verifier baad me, alag
    if (ag.name === 'repair') continue;        // repair sirf issues mile to
    if (DRY && HEAVY.has(ag.name)) {
      results[ag.name] = { agent: ag.name, skipped: true, jsFails: 0, mutation: -1 };
      continue;
    }
    try {
      results[ag.name] = await ag.run({});
    } catch (e) {
      results[ag.name] = { agent: ag.name, error: e.message.slice(0, 80) };
    }
  }
  step('full audit', {
    ok: (results.auditor && results.auditor.errors === 0),
    detail: `deepscan ${results.auditor ? results.auditor.errors + 'e/' + results.auditor.warns + 'w' : '?'}`
  });

  // 3. FIND WEAKNESSES
  const weak = [];
  if (results.auditor && results.auditor.errors > 0)
    weak.push({ kind: 'code', msg: results.auditor.errors + ' deepscan error', sev: 9 });
  if (results.tester && !results.tester.skipped) {
    if (results.tester.jsFails > 0) weak.push({ kind: 'test', msg: results.tester.jsFails + ' test fail', sev: 10 });
    if (results.tester.mutation >= 0 && results.tester.mutation < 70)
      weak.push({ kind: 'test', msg: 'mutation ' + results.tester.mutation + '%', sev: 8 });
  }
  if (results.security && !results.security.clean)
    weak.push({ kind: 'security', msg: results.security.issues.join('; '), sev: 10 });
  if (results.architect && results.architect.tooBig.length)
    weak.push({ kind: 'arch', msg: 'bade module: ' + results.architect.tooBig.join(','), sev: 4 });
  if (results.research && results.research.withSource < results.research.found)
    weak.push({ kind: 'research', msg: (results.research.found - results.research.withSource) + ' note bina source', sev: 3 });

  weak.sort((a, b) => b.sev - a.sev);
  step('weaknesses', { ok: weak.length === 0, detail: weak.length ? weak.length + ' mile' : 'koi nahi' });

  // 4. DECISION — kya karna hai
  const top = weak[0];
  const decision = decide(
    top ? 'fix: ' + top.msg : 'no action',
    top ? `sabse bada gap (severity ${top.sev})` : 'sab theek',
    top ? 'score badhega' : 'score same',
    top ? 0.7 : 0.9
  );
  step('decision', { detail: decision.action.slice(0, 50) });

  // 5. REPAIR PROPOSAL (khud nahi badalta — sandbox chahiye)
  if (top && !DRY) {
    const rep = await A.repair.run({ issues: weak });
    step('repair proposal', { ok: true, detail: rep.proposed + ' action' });
    // NOTE: asli code badlav abhi nahi — kyunki autonomous code change
    // ke liye sandbox + human review chahiye. Yeh honest limit hai.
  } else if (top && DRY) {
    step('repair proposal', { detail: 'dry run — skip' });
  }

  // 6. INDEPENDENT VERIFY — alag agent, alag naap
  const ver = await A.verifier.run({});
  step('independent verify', {
    ok: ver.ok,
    detail: ver.checks.map(c => c.name + (c.ok ? '✓' : '✗')).join(' ')
  });

  // 7. LEARN — sirf verified
  learn(
    top ? `cycle ${n}: ${top.msg}` : `cycle ${n}: koi weakness nahi`,
    ver.ok,
    { weak: weak.length, verify: ver.ok, mutation: results.tester ? results.tester.mutation : null }
  );
  step('learn', { ok: true, detail: ver.ok ? 'verified' : 'unverified — ignore' });

  // 8. DECISION OUTCOME — verify hua to predicted sach maano
  const d = load('asei-decisions.json', { items: [] });
  const mine = d.items.find(x => x.id === decision.id);
  if (mine) {
    mine.outcome = ver.ok ? decision.predicted : 'failed';
    mine.verifiedAt = new Date().toISOString();
    save('asei-decisions.json', d);
  }

  return {
    cycle: n, ms: Date.now() - t0,
    steps: log,
    weak: weak.slice(0, 5),
    verified: ver.ok,
    agents: Object.keys(results).length + 1
  };
}

(async () => {
  if (!flag('--json')) {
    console.log('='.repeat(64));
    console.log('ASEI — Autonomous Self-Evolving Intelligence Engine');
    console.log('='.repeat(64));
    console.log('agents: ' + A.ALL.length + ' | safety: backup→sandbox→verify→deploy');
    console.log('mode: ' + (DRY ? 'DRY RUN (kuch nahi badlega)' : 'live'));
  }

  const out = [];
  for (let i = 1; i <= CYCLES; i++) out.push(await cycle(i));

  // ── SUMMARY ────────────────────────────────────────────────────
  const hist = load('asei-history.json', { runs: [] });
  hist.runs.push({ when: new Date().toISOString(), cycles: out.length,
                   verified: out.every(o => o.verified),
                   weak: out.reduce((a, o) => a + o.weak.length, 0) });
  if (hist.runs.length > 100) hist.runs.shift();
  save('asei-history.json', hist);

  if (flag('--json')) {
    console.log(JSON.stringify(out, null, 1));
  } else {
    const last = out[out.length - 1];
    console.log('\n' + '='.repeat(64));
    console.log('  cycles: ' + out.length + ' | ' + last.ms + 'ms');
    console.log('  verified: ' + (out.every(o => o.verified) ? '✅ sab' : '❌ kuch fail'));
    console.log('  weaknesses: ' + last.weak.length);
    if (last.weak.length) {
      console.log('\n  sabse bade:');
      last.weak.slice(0, 4).forEach(w => console.log('    [' + w.sev + '] ' + w.msg));
    }
    console.log('\n  mapping/asei-decisions.json · asei-learned.json · asei-history.json');
  }
  process.exit(out.every(o => o.verified) ? 0 : 1);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
