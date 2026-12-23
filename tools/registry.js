#!/usr/bin/env node
/**
 * registry.js — poore system ka ek hi jagah hisaab.
 *
 * SIDE EFFECT: mapping/registry.json likhta hai.
 *
 * ## Kyun — Arjun ne bola
 *
 * *"Ise connect karo, kaun-kaun si report connect hai kya kya hai sab
 * kuchh, computer tarike se hona chahiye."*
 *
 * Matlab: **ek hi jagah** dikhe ki kya-kya hai, kahan juda hai, aur
 * kahan nahi. Haath se list rakhna nahi — **automated**.
 *
 * ## Kya track karta hai
 *
 * 1. **REPOS** — GitHub par kitne repo, kaun se connected hain
 * 2. **REPORTS** — mapping/ me kaun si report banti hai, kaun banati hai
 * 3. **TOOLS** — kitne tool, kaun audit me, kaun auto me
 * 4. **LINKS** — kaun sa tool kaun si report banata hai
 *
 *   node tools/registry.js [--json] [--connect <repo>]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = process.cwd();
const JSONOUT = process.argv.includes('--json');
const CONNECT = (() => {
  const i = process.argv.indexOf('--connect');
  return i > 0 ? process.argv[i + 1] : null;
})();

function sh(cmd, cwd, t) {
  try { return execSync(cmd, { cwd: cwd || ROOT, encoding: 'utf8', timeout: t || 60000, maxBuffer: 20 * 1024 * 1024 }); }
  catch (e) { return ''; }
}

// ── 1. REPOS ─────────────────────────────────────────────────────
function getRepos() {
  const out = sh('gh repo list bhupendarsingh785 --limit 100 --json name,visibility,updatedAt,description,pushedAt', ROOT, 90000);
  if (!out.trim()) return [];
  try { return JSON.parse(out); } catch (e) { return []; }
}

// ── 2. REPORTS ───────────────────────────────────────────────────
/** mapping/ me kaun si report banti hai, aur kaun banata hai. */
function getReports() {
  const mdir = path.join(ROOT, 'mapping');
  if (!fs.existsSync(mdir)) return [];
  const reports = [];
  for (const f of fs.readdirSync(mdir)) {
    if (!f.endsWith('.json')) continue;
    const fp = path.join(mdir, f);
    let when = null, keys = [];
    try {
      const d = JSON.parse(fs.readFileSync(fp, 'utf8'));
      when = d.when || null;
      keys = Object.keys(d).slice(0, 6);
    } catch (e) { /* fallback: parse fail — file corrupt */ }
    // kaun banata hai — grep
    const producers = [];
    for (const dir of ['tools', 'asei']) {
      const d2 = path.join(ROOT, dir);
      if (!fs.existsSync(d2)) continue;
      for (const tf of fs.readdirSync(d2)) {
        if (!/\.(js|py)$/.test(tf)) continue;
        const src = fs.readFileSync(path.join(d2, tf), 'utf8');
        if (src.includes(`'${f}'`) || src.includes(`"${f}"`)) {
          producers.push(dir + '/' + tf);
        }
      }
    }
    reports.push({ file: 'mapping/' + f, when, keys, producers });
  }
  return reports;
}

// ── 3. TOOLS ─────────────────────────────────────────────────────
function getTools() {
  const auditSrc = fs.existsSync(path.join(ROOT, 'tools', 'audit.py'))
    ? fs.readFileSync(path.join(ROOT, 'tools', 'audit.py'), 'utf8') : '';
  const autoSrc = fs.existsSync(path.join(ROOT, 'asei', 'auto.js'))
    ? fs.readFileSync(path.join(ROOT, 'asei', 'auto.js'), 'utf8') : '';

  // HELPERS — yeh standalone tool nahi, dusre tool se call hote hain.
  // Inhe "orphan" ginna galat hai.
  const HELPERS = new Set([
    'tools/coverage.py', 'tools/hashcore.py', 'tools/knowledge_graph.py',
    'tools/ghcollect.py', 'tools/verify_upstreams.py',
    'asei/safety.js', 'asei/astreport.js'
  ]);

  const tools = [];
  for (const dir of ['tools', 'asei']) {
    const d = path.join(ROOT, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      if (!/\.(js|py)$/.test(f)) continue;
      const inAudit = auditSrc.includes(f);
      const inAuto = autoSrc.includes(f);
      const name = dir + '/' + f;
      tools.push({ name, audit: inAudit, auto: inAuto, helper: HELPERS.has(name) });
    }
  }
  return tools;
}

// ── 4. CONNECT — repo ko track karo ──────────────────────────────
function connectRepo(name) {
  const regFile = path.join(ROOT, 'mapping', 'registry.json');
  let reg = { connected: [] };
  try { reg = JSON.parse(fs.readFileSync(regFile, 'utf8')); } catch (e) { /* fallback: naya */ }
  if (!reg.connected) reg.connected = [];

  const exists = reg.connected.find(c => c.repo === name);
  if (exists) {
    exists.checkedAt = new Date().toISOString();
    console.log(`  ${name} already connected`);
  } else {
    // clone karke dekho kya hai
    const dir = '/tmp/reg-' + name;
    sh(`rm -rf ${dir} && git clone --depth 1 https://github.com/bhupendarsingh785/${name}.git ${dir} 2>/dev/null`, ROOT, 120000);
    const files = sh(`find ${dir} -type f -not -path "*/.git/*" 2>/dev/null | wc -l`, ROOT).trim();
    const hasReadme = fs.existsSync(path.join(dir, 'README.md'));
    const readme = hasReadme ? fs.readFileSync(path.join(dir, 'README.md'), 'utf8').slice(0, 200) : '';
    reg.connected.push({
      repo: name, files: +files || 0, hasReadme,
      summary: readme.split('\n').filter(l => l.trim() && !l.startsWith('#')).join(' ').slice(0, 120),
      checkedAt: new Date().toISOString()
    });
    console.log(`  ${name} connected — ${files} file`);
  }
  fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
  fs.writeFileSync(regFile, JSON.stringify(reg, null, 1));
}

// ── MAIN ─────────────────────────────────────────────────────────
if (CONNECT) { connectRepo(CONNECT); process.exit(0); }

const repos = getRepos();
const reports = getReports();
const tools = getTools();
const regFile = path.join(ROOT, 'mapping', 'registry.json');
let connected = [];
try { connected = JSON.parse(fs.readFileSync(regFile, 'utf8')).connected || []; } catch (e) { /* fallback */ }
const connectedNames = new Set(connected.map(c => c.repo));

const ledger = {
  when: new Date().toISOString(),
  repos: {
    total: repos.length,
    list: repos.map(r => ({ name: r.name, visibility: r.visibility,
                            connected: connectedNames.has(r.name),
                            updated: (r.pushedAt || r.updatedAt || '').slice(0, 10) }))
  },
  reports: { total: reports.length, list: reports },
  tools: {
    total: tools.length,
    inAudit: tools.filter(t => t.audit).length,
    inAuto: tools.filter(t => t.auto).length,
    helpers: tools.filter(t => t.helper).length,
    orphan: tools.filter(t => !t.audit && !t.auto && !t.helper).map(t => t.name)
  }
};

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'registry.json'),
  JSON.stringify({ ...ledger, connected }, null, 1));

if (JSONOUT) {
  console.log(JSON.stringify(ledger, null, 1));
} else {
  console.log('='.repeat(70));
  console.log('SYSTEM REGISTRY — sab kuch ek jagah');
  console.log('='.repeat(70));
  console.log(`\n  REPOS: ${ledger.repos.total} GitHub · ${connected.length} connected`);
  for (const r of ledger.repos.list.slice(0, 10)) {
    console.log(`    ${r.connected ? '✅' : '  '} ${r.name.padEnd(42)} ${r.visibility.padEnd(8)} ${r.updated}`);
  }
  if (ledger.repos.list.length > 10) console.log(`    ... ${ledger.repos.list.length - 10} more`);

  console.log(`\n  REPORTS: ${ledger.reports.total} (mapping/ me)`);
  for (const r of reports.slice(0, 12)) {
    const prod = r.producers.length ? r.producers[0].split('/').pop() : '?';
    console.log(`    ${r.file.padEnd(34)} ← ${prod}`);
  }
  if (reports.length > 12) console.log(`    ... ${reports.length - 12} more`);

  console.log(`\n  TOOLS: ${ledger.tools.total} · audit ${ledger.tools.inAudit} · auto ${ledger.tools.inAuto}`);
  console.log(`    helper (dusre tool se chalta hai): ${ledger.tools.helpers}`);
  if (ledger.tools.orphan.length) {
    console.log(`    ORPHAN (na audit na auto na helper): ${ledger.tools.orphan.join(', ')}`);
  } else {
    console.log('    ✅ koi orphan nahi — sab juda hua');
  }
  console.log('\n  mapping/registry.json');
}
