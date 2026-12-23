/**
 * safety.js — ASEI ka suraksha layer.
 *
 * ## Kyun sabse pehle
 *
 * Doc ka §8: "Self-upgrade ka matlab yeh nahi ki system apni suraksha
 * hata kar kuch bhi kar sake." Isliye suraksha **pehle** banti hai, baad me
 * nahi. Har badlav backup → sandbox → test → verify → deploy ke raaste se
 * jaata hai. Koi shortcut nahi.
 *
 * ## Raasta
 *
 *   backup()   → poora snapshot
 *   sandbox()  → alag copy me kaam
 *   verify()   → independent check (jo likha usne khud verify na kare)
 *   deploy()   → sirf sab pass hone par
 *   rollback() → fail par wapas
 *
 * ## Immutable (kabhi nahi badalta)
 *
 * - API keys / secrets — kabhi file me nahi
 * - Safety files khud (safety.js, audit.py ke guards)
 * - Human approval wale decisions
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = process.cwd();
const STATE = path.join(ROOT, 'mapping', 'asei-state.json');

/** Immutable — inhe ASEI kabhi badal nahi sakta. */
const IMMUTABLE = [
  'asei/safety.js',
  'tools/selfguard.py',
  'tools/hashcore.py',
  '.gitignore',
  'keys.env'
];

/** Human approval chahiye — ASEI khud nahi kar sakta. */
const NEEDS_APPROVAL = [
  'delete', 'rm -rf', 'git reset --hard', 'git push --force',
  'drop table', 'chmod 777', 'curl | sh'
];

function load() {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); }
  catch (e) { return { version: 0, history: [], snapshots: [] }; }
}
function save(s) {
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(s, null, 1));
}

function sha(file) {
  try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
  catch (e) { return null; }
}

/**
 * BACKUP — poore project ka snapshot (hash list).
 * Asli file copy nahi (bhaari), par har file ka hash + git state.
 */
function backup(label) {
  const s = load();
  const files = {};
  function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === '__pycache__') continue;
      const fp = path.join(d, e.name);
      if (e.isDirectory()) walk(fp);
      else {
        const rel = path.relative(ROOT, fp);
        // GENERATED STATE — inhe backup me na lo. Yeh har run par badalte
        // hain (asei-state.json khud backup likhta hai), isliye turant
        // diff me "changed" dikhte hain — jhooth.
        if (/^mapping\/(asei-|mutation|deepscan|truthcheck|selfupgrade|acceptance)/.test(rel)) continue;
        const h = sha(fp);
        if (h) files[rel] = h;
      }
    }
  }
  walk(ROOT);
  const snap = {
    label: label || 'snap',
    when: new Date().toISOString(),
    files,
    count: Object.keys(files).length,
    version: s.version
  };
  s.snapshots.push(snap);
  if (s.snapshots.length > 20) s.snapshots.shift();
  save(s);
  return snap;
}

/** Backup se compare — kya badla, kya gaya. */
function diff(snap) {
  const now = {};
  function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === '__pycache__') continue;
      const fp = path.join(d, e.name);
      if (e.isDirectory()) walk(fp);
      else {
        const rel = path.relative(ROOT, fp);
        if (/^mapping\/(asei-|mutation|deepscan|truthcheck|selfupgrade|acceptance)/.test(rel)) continue;
        const h = sha(fp); if (h) now[rel] = h;
      }
    }
  }
  walk(ROOT);
  const changed = [], added = [], removed = [];
  for (const f in now) {
    if (!(f in snap.files)) added.push(f);
    else if (snap.files[f] !== now[f]) changed.push(f);
  }
  for (const f in snap.files) if (!(f in now)) removed.push(f);
  return { changed, added, removed };
}

/** Immutable file chhua to error. */
function guard(files) {
  const bad = files.filter(f => IMMUTABLE.some(i => f === i || f.startsWith(i + '/')));
  if (bad.length) {
    return { ok: false, why: 'immutable file chhua: ' + bad.join(', ') };
  }
  return { ok: true };
}

/** Command safe hai? Human approval chahiye? */
function classify(cmd) {
  const c = String(cmd).toLowerCase();
  for (const p of NEEDS_APPROVAL) {
    if (c.includes(p)) return { safe: false, why: 'human approval chahiye: ' + p };
  }
  return { safe: true };
}

/** Sandbox — alag copy me kaam karo, asli ko chhedo mat. */
function sandbox() {
  const dir = path.join('/tmp', 'asei-sandbox-' + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  try {
    execSync(`cd ${ROOT} && tar -cf - --exclude=node_modules --exclude=.git . 2>/dev/null | tar -xf - -C ${dir}`,
      { shell: '/bin/bash', stdio: 'ignore' });
  } catch (e) { /* partial ok */ }
  return dir;
}

/** Independent verification — jo likha usne khud verify na kare. */
function verify(dir) {
  const results = [];
  function run(name, cmd) {
    try {
      execSync(cmd, { cwd: dir || ROOT, stdio: 'ignore', timeout: 200000, shell: '/bin/bash' });
      results.push({ name, ok: true });
    } catch (e) {
      results.push({ name, ok: false });
    }
  }
  run('syntax (node)', 'node -e "require(\'./engine/physics.js\')"');
  run('audit', 'python3 tools/audit.py');
  run('tests', 'npm test --silent');
  const ok = results.every(r => r.ok);
  return { ok, results };
}

/**
 * Rollback — TRACKED files ko git se wapas laao.
 *
 * BUG tha: `git clean -fd` bhi chalata tha — jo UNTRACKED files ko
 * DELETE kar deta hai. Acceptance test ke andar rollback chala aur
 * `asei/accept.js` (jo abhi track nahi hua tha) DELETE ho gaya.
 *
 * Niyam: rollback sirf TRACKED files ko restore karta hai. Naye file
 * (untracked) ko delete karna "rollback" nahi, "data loss" hai.
 */
function rollback() {
  try {
    execSync('git checkout -- .', { cwd: ROOT, stdio: 'ignore' });
    return { ok: true, note: 'tracked files restored (untracked safe)' };
  } catch (e) { return { ok: false, why: e.message }; }
}

/** Audit log — har badlav likha jaye. */
function log(entry) {
  const s = load();
  s.history.push({ when: new Date().toISOString(), ...entry });
  if (s.history.length > 500) s.history.shift();
  save(s);
  return entry;
}

module.exports = { backup, diff, guard, classify, sandbox, verify, rollback,
                   log, load, save, IMMUTABLE, NEEDS_APPROVAL, ROOT };
