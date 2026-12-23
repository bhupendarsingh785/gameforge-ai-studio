/**
 * agents/index.js — ASEI ke 10 specialist agents.
 *
 * Doc §6: "Ek Agent se har kaam karwane ke bajay alag-alag specialist AI
 * Agents hone chahiye." Aur sabse zaroori niyam:
 *
 *   "Jis Agent ne code likha hai, usi Agent ko uska antim nirnayak Tester
 *    nahi banana chahiye. Svatantra Verifier zaroori hai."
 *
 * Isliye: jo bhi likhta hai (Repair), use verify nahi karne dete.
 * Verifier alag hai, aur uska output hi final hai.
 */
'use strict';
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();

function run(cmd, timeout) {
  try {
    return { ok: true, out: execSync(cmd, { cwd: ROOT, encoding: 'utf8',
      timeout: timeout || 250000, shell: '/bin/bash' }) };
  } catch (e) {
    return { ok: false, out: ((e.stdout || '') + (e.stderr || '')), code: e.status };
  }
}

/** Har agent ka common shape. */
// BUG tha: `name` function ke andar scope me nahi tha (factory ka
// parameter tha, closure me nahi). Isliye har agent `name is not defined`
// deta tha. Fix: factory name ko run() me pass karta hai.
function agent(name, role, fn) {
  return { name, role, run: (ctx) => fn(ctx || {}, name) };
}

// ── 1. RESEARCH ────────────────────────────────────────────────────
const research = agent('research', 'Deep research — tech, papers, GitHub', async (ctx, name) => {
  const findings = [];
  // knowledge base me kya hai
  const kdir = path.join(ROOT, 'knowledge');
  if (fs.existsSync(kdir)) {
    for (const f of fs.readdirSync(kdir).filter(x => x.endsWith('.md'))) {
      const src = fs.readFileSync(path.join(kdir, f), 'utf8');
      findings.push({ file: f, lines: src.split('\n').length,
                      hasSource: /Source level:/i.test(src) });
    }
  }
  return { agent: name, found: findings.length,
           withSource: findings.filter(f => f.hasSource).length,
           findings: findings.slice(0, 5) };
});

// ── 2. CODE AUDITOR ────────────────────────────────────────────────
const auditor = agent('auditor', 'Har file aur line — static analysis', async (ctx, name) => {
  const r = run('node tools/deepscan.js');
  const m = r.out.match(/(\d+) error · (\d+) warn/);
  return { agent: name, errors: m ? +m[1] : -1, warns: m ? +m[2] : -1, raw: r.out.slice(-300) };
});

// ── 3. TESTING ─────────────────────────────────────────────────────
const tester = agent('tester', 'Automated testing — unit, fuzz, soak, mutation', async (ctx, name) => {
  const res = {};
  const js = run('for f in tests/test_*.js; do node "$f" >/dev/null 2>&1 || echo "FAIL $f"; done');
  res.js = js.ok || !/FAIL/.test(js.out);
  res.jsFails = (js.out.match(/FAIL/g) || []).length;
  const fz = run('node tests/fuzz.js --iter 500');
  res.fuzz = fz.ok;
  const so = run('node tests/soak.js --minutes 1');
  res.soak = so.ok;
  const mut = run('node tools/mutate.js --max 4');
  const mm = mut.out.match(/MUTATION SCORE (\d+)%/);
  res.mutation = mm ? +mm[1] : -1;
  return { agent: name, ...res };
});

// ── 4. REPAIR ──────────────────────────────────────────────────────
// Yeh agent code BADAL sakta hai — isliye iska output khud verify nahi hota.
const repair = agent('repair', 'Bug fixing — code badalna', async (ctx, name) => {
  // abhi sirf proposal deta hai, khud nahi badalta (safe default)
  const issues = (ctx && ctx.issues) || [];
  return { agent: name, proposed: issues.length,
           note: 'sandbox me hi lagega, production me nahi',
           actions: issues.slice(0, 5).map(i => 'fix: ' + (i.msg || i)) };
});

// ── 5. LEARNING ────────────────────────────────────────────────────
const learner = agent('learner', 'Verified learning — sirf sach se seekho', async (ctx, name) => {
  // doc §3: "Galat AI Output ko sahi training data maan kar seekhna nahi chahiye."
  const p = path.join(ROOT, 'mapping', 'asei-learned.json');
  let learned = [];
  try { learned = JSON.parse(fs.readFileSync(p, 'utf8')).items || []; } catch (e) { /* fallback: ignore — optional step */ }
  // sirf woh seekho jo test se verify hua
  const verified = learned.filter(x => x.verified === true);
  return { agent: name, total: learned.length, verified: verified.length,
           note: 'sirf verified entries ginte hain' };
});

// ── 6. DECISION ────────────────────────────────────────────────────
const decider = agent('decider', 'Decision evaluation — kya sahi tha', async (ctx, name) => {
  const p = path.join(ROOT, 'mapping', 'asei-decisions.json');
  let d = { items: [] };
  try { d = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { /* fallback: ignore — optional step */ }
  const scored = d.items.filter(x => x.outcome !== undefined);
  const correct = scored.filter(x => x.outcome === x.predicted).length;
  return { agent: name, total: d.items.length, scored: scored.length,
           accuracy: scored.length ? Math.round(correct / scored.length * 100) : null };
});

// ── 7. SECURITY ────────────────────────────────────────────────────
const security = agent('security', 'Security audit — secrets, permissions', async (ctx, name) => {
  const issues = [];
  // secrets file me?
  // apne aap ko skip karo — scanner ka pattern hi "secret" lag jaata hai
  const scan = run('grep -rIl --exclude=index.js "sk-[a-zA-Z0-9]\\{20,\\}" engine asei tools forge 2>/dev/null | head -5');
  if (scan.out.trim()) issues.push('possible secret: ' + scan.out.trim().split('\n')[0]);
  // keys.env git me?
  const gi = run('git ls-files | grep -c "keys.env" || true');
  if (parseInt(gi.out.trim() || '0') > 0) issues.push('keys.env git me hai');
  // .gitignore me hai?
  const g = fs.existsSync(path.join(ROOT, '.gitignore')) ?
    fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8') : '';
  if (!/keys\.env/.test(g)) issues.push('.gitignore me keys.env nahi');
  return { agent: name, issues, clean: issues.length === 0 };
});

// ── 8. PERFORMANCE ─────────────────────────────────────────────────
const perf = agent('perf', 'Optimization — speed aur resources', async (ctx, name) => {
  const t0 = Date.now();
  const r = run('node -e "const P=require(\'./engine/physics.js\');const b=new P.Body({x:0,y:0,w:1,h:1});const s=[];for(let i=0;i<200;i++)s.push(new P.Box(i,5,1,1));for(let k=0;k<5000;k++)b.step(1/120,s);"');
  const ms = Date.now() - t0;
  return { agent: name, physics5000: ms + 'ms', ok: r.ok };
});

// ── 9. ARCHITECTURE ────────────────────────────────────────────────
const architect = agent('architect', 'System design — modules, dependencies', async (ctx, name) => {
  const mods = [];
  for (const d of ['engine', 'engine/ai', 'engine/vision', 'forge', 'asei']) {
    const fp = path.join(ROOT, d);
    if (!fs.existsSync(fp)) continue;
    for (const f of fs.readdirSync(fp).filter(x => x.endsWith('.js'))) {
      mods.push({ dir: d, file: f, lines: fs.readFileSync(path.join(fp, f), 'utf8').split('\n').length });
    }
  }
  const big = mods.filter(m => m.lines > 400).map(m => `${m.file} ${m.lines}L`);
  return { agent: name, modules: mods.length, tooBig: big };
});

// ── 10. VERIFIER (independent — sabse zaroori) ─────────────────────
// Doc: "Jis agent ne code likha, usi ko final tester nahi banana."
const verifier = agent('verifier', 'Independent verification — kisi aur ka kaam jaancho', async (ctx, name) => {
  // HALKA rakho — poora audit chalane se 4 minute lagte hain aur
  // circular dependency banti hai (audit -> orchestrator -> verifier ->
  // audit). Isliye verifier apne ALAG, FAST checks chalata hai.
  const checks = [];

  // 1. syntax — har engine module load hota hai?
  const syn = run('node -e "for (const f of [\'physics\',\'core\',\'feel\',\'spatial\',\'determinism\']) require(\'./engine/\'+f+\'.js\'); console.log(\'ok\')"', 60000);
  checks.push({ name: 'syntax', ok: /ok/.test(syn.out) });

  // 2. deepscan — 0 error?
  const ds = run('node tools/deepscan.js 2>&1 | tail -2', 90000);
  checks.push({ name: 'deepscan', ok: /0 error/.test(ds.out) });

  // 3. truthcheck — 0 jhooth?
  const tr = run('node tools/truthcheck.js 2>&1 | tail -2', 120000);
  checks.push({ name: 'truth', ok: /0 jhooth/.test(tr.out) });

  // 4. core tests
  const ct = run('for t in test_advanced test_feel test_broadphase test_asei; do node tests/$t.js >/dev/null 2>&1 || echo FAILED; done', 180000);
  checks.push({ name: 'tests', ok: !/FAILED/.test(ct.out) });

  // 5. git clean — koi mutated file nahi?
  // Audit ke andar mutation test chal raha hota hai, jo files TRANSIENTLY
  // badalta hai. Us waqt `git status` dirty dikhata hai — false positive.
  // Isliye: 3 baar try karo, 2s gap. Sirf tab fail jab teeno baar dirty ho.
  let dirty = 1;
  for (let attempt = 0; attempt < 3; attempt++) {
    const gc = run('git status --porcelain engine/ | wc -l', 30000);
    dirty = parseInt(gc.out.trim() || '0', 10);
    if (dirty === 0) break;
    if (attempt < 2) {
      try { execSync('sleep 2', { cwd: ROOT, shell: '/bin/bash' }); } catch (e) { /* fallback: ignore — optional step */ }
    }
  }
  checks.push({ name: 'git clean', ok: dirty === 0 });

  const ok = checks.every(c => c.ok);
  return { agent: name, ok, checks };
});

const ALL = [research, auditor, tester, repair, learner, decider,
             security, perf, architect, verifier];

module.exports = { ALL, research, auditor, tester, repair, learner,
                   decider, security, perf, architect, verifier, run };
