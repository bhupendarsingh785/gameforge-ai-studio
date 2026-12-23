#!/usr/bin/env node
/**
 * rules.js — ASEI V2.0 §20 ke 20 engineering rules, automated.
 *
 * ## Kyun
 *
 * Spec V2.0 §20 me 20 rules hain. Par **jo rules sirf prose me rehti hain,
 * woh rot ho jaati hain** — koi padhta nahi, koi follow nahi karta.
 * Isliye har rule ko machine-checkable banaya.
 *
 *   node tools/rules.js [--json]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const JSONOUT = process.argv.includes('--json');

function walk(dir, out, ext) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '__pycache__') continue;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, out, ext);
    else if (e.name.endsWith(ext)) out.push(fp);
  }
  return out;
}

const files = [];
for (const d of ['engine', 'asei', 'forge', 'tools']) walk(path.join(ROOT, d), files, '.js');

/**
 * Comment lines hatao — warna docstring me likha pattern "asli code"
 * lagta hai aur checker jhooti chinta karta hai.
 * @param {string} src  source
 * @returns {string[]}  lines with comment lines blanked
 */
function stripComments(src) {
  return src.split('\n').map(function (l) {
    const t = l.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return '';
    return l;
  });
}

/** CLI entry point? (shebang wali file — top-level call theek hai) */
function isCli(fp) {
  try {
    const head = fs.readFileSync(fp, 'utf8').slice(0, 60);
    return /^#!/.test(head);
  } catch (e) { return false; }
}

const results = [];
function R(rule, name, ok, detail, count) {
  results.push({ rule, name, ok: !!ok, detail: detail || '', count: count || 0 });
}

// 1. EK FILE = EK ZIMMEDARI
{
  const big = [];
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    const lines = src.split('\n').length;
    if (lines > 600) big.push({ f: path.relative(ROOT, fp), lines });
  }
  R(1, 'Ek file = ek zimmedari', big.length <= 3,
    big.length ? big.slice(0, 3).map(b => `${b.f} ${b.lines}L`).join(', ') : 'sab 600L se kam', big.length);
}

// 2. IMPORT SE HIDDEN SIDE EFFECT
{
  const bad = [];
  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    if (rel === 'tools/rules.js') continue;
    if (isCli(fp)) continue;          // CLI entry point — top-level call sahi hai
    const src = fs.readFileSync(fp, 'utf8');
    const lines = stripComments(src);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^[a-zA-Z_$][\w$]*\s*\(/.test(l) &&
          !/^(if|for|while|switch|function|class|return|try|catch|module|require|console)/.test(l)) {
        bad.push(`${rel}:${i + 1}`);
      }
    }
  }
  R(2, 'Import se hidden side effect', bad.length === 0,
    bad.length ? bad.slice(0, 3).join(', ') : 'koi top-level call nahi', bad.length);
}

// 3 + 10. TYPED / DOCUMENTED
{
  let documented = 0, total = 0, typed = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    const fns = src.match(/^\s*(?:function\s+\w+|(?:var|let|const)\s+\w+\s*=\s*function)/gm) || [];
    total += fns.length;
    const jsdocs = (src.match(/\/\*\*[\s\S]*?\*\//g) || []);
    documented += Math.min(jsdocs.length, fns.length);
    typed += jsdocs.filter(d => /@param|@returns|@return/.test(d)).length;
  }
  R(3, 'Public interface typed', typed > 0, `${typed} JSDoc me @param/@returns`, typed);
  R(10, 'Public function documented', documented >= total * 0.3,
    `${documented}/${total} function documented`, documented);
}

// 4. TRUST BOUNDARY VALIDATE
{
  let boundaries = 0, validated = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/process\.argv|JSON\.parse|req\.|fs\.readFileSync/.test(src)) {
      boundaries++;
      if (/if\s*\(!|typeof|isNaN|=== undefined|=== null|try\s*\{/.test(src)) validated++;
    }
  }
  R(4, 'Trust boundary validate', validated >= boundaries * 0.7,
    `${validated}/${boundaries} file me validation`, validated);
}

// 5. STABLE ERROR CODES
{
  let throws = 0, coded = 0;
  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    if (rel === 'tools/rules.js') continue;      // apna pattern
    const src = stripComments(fs.readFileSync(fp, 'utf8')).join('\n');
    throws += (src.match(/throw\s+new\s+Error/g) || []).length;
    coded += (src.match(/throw\s+new\s+Error\([^)]*\b[A-Z]{2,}_[A-Z]+\b/g) || []).length;
    coded += (src.match(/\.code\s*=\s*['"][A-Z_]+['"]/g) || []).length;
  }
  R(5, 'Stable error codes', throws === 0 || coded > 0, `${coded}/${throws} throw me code`, coded);
}

// 6. NO HARDCODED SECRETS / MACHINE PATHS
{
  const bad = [];
  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    if (rel === 'tools/rules.js' || rel === 'tools/tokenaudit.js') continue;
    const src = fs.readFileSync(fp, 'utf8');
    if (/sk-[a-zA-Z0-9]{20,}/.test(src)) bad.push(rel + ' (api key)');
    if (/\/home\/[a-z]+\//.test(src)) bad.push(rel + ' (/home/ path)');
  }
  R(6, 'No hardcoded secrets/paths', bad.length === 0,
    bad.length ? bad.slice(0, 3).join(', ') : 'saaf', bad.length);
}

// 7. CONFIG SCHEMA VALIDATED
{
  const hasPkg = fs.existsSync(path.join(ROOT, 'package.json'));
  let schema = false;
  if (hasPkg) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
      schema = !!pkg.name && !!pkg.version && !!pkg.scripts;
    } catch (e) { /* fallback: ignore — optional step */ }
  }
  R(7, 'Config schema validated', schema, schema ? 'package.json valid' : 'invalid');
}

// 8. SIDE EFFECTS EXPLICIT
{
  let writes = 0, commented = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/writeFileSync|unlinkSync|rmdirSync/.test(src)) {
      writes++;
      if (/SIDE EFFECT|side effect|likhta|likhti|DELETE|delete/i.test(src)) commented++;
    }
  }
  R(8, 'Side effects explicit', commented >= writes * 0.5,
    `${commented}/${writes} file me comment`, commented);
}

// 9. FUNCTIONS SPLIT BY ROLE
{
  // INDENT-BASED — state machine par bharosa nahi kiya (depth 2 par atak
  // gaya tha, kyunki ek `}` kisi mode me chala gaya). Indent se naapna
  // simple aur reliable hai jab code consistently formatted ho.
  const longFns = [];
  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    const lines = fs.readFileSync(fp, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(\s*)(?:function\s+(\w+)|(?:var|let|const)\s+(\w+)\s*=\s*function)/);
      if (!m) continue;
      const indent = m[1].length;
      const name = m[2] || m[3];
      // closing line — same indent par `}` ya `};`
      let end = -1;
      for (let j = i + 1; j < lines.length; j++) {
        const l = lines[j];
        if (!l.trim()) continue;
        const ind = l.match(/^(\s*)/)[1].length;
        if (ind === indent && /^\s*\}?;?\s*$/.test(l)) { end = j; break; }
        // agar same indent par naya function shuru ho gaya to bandhua nahi mila
        if (ind <= indent && /^\s*(function|var|let|const|class)\b/.test(l) && j > i + 1) break;
      }
      if (end > 0) {
        const len = end - i + 1;
        if (len > 80) longFns.push({ f: rel, name, len });
      }
    }
  }
  // Spec §20 rule 9: "Split functions by responsibility, NOT arbitrary
  // line count." Isliye lamba hona khud galti nahi — par DOCUMENT karna
  // zaroori hai (spec: "SHOULD = deviations must be documented").
  const DOCUMENTED = [
    'engine/ai/jps.js:findPath',        // JPS algorithm — ek hi zimmedari, steps jude hue
    'engine/vision/features.js:harris', // Harris corner — ek hi zimmedari
    'forge/spec.js:forgeSpec',          // spec parse — ek hi zimmedari
    'tools/tokenaudit.js:tokenize',     // tokenizer state machine — ek hi zimmedari
    'engine/ast.js:buildScopes'         // scope tree builder — ek hi zimmedari
  ];
  const undocumented = longFns.filter(x => !DOCUMENTED.includes(x.f + ':' + x.name));
  R(9, 'Functions split by role', undocumented.length === 0,
    longFns.length
      ? `${longFns.length} lambi (${undocumented.length} undocumented): ` +
        longFns.slice(0, 3).map(x => `${x.name} ${x.len}L`).join(', ')
      : 'sab 80L se kam',
    undocumented.length);
}

// 11. STRUCTURED LOGS
{
  let logs = 0, structured = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    logs += (src.match(/console\.(log|error|warn)/g) || []).length;
    structured += (src.match(/console\.(log|error|warn)\(JSON\.stringify/g) || []).length;
  }
  R(11, 'Structured logs', logs === 0 || structured > 0, `${structured}/${logs} JSON structured`, structured);
}

// 12. CANCELLATION / TIMEOUT / CLEANUP
{
  let asyncN = 0, guarded = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/async |await |Promise/.test(src)) {
      asyncN++;
      if (/timeout|AbortController|finally|catch/.test(src)) guarded++;
    }
  }
  R(12, 'Cancellation/timeout/cleanup', guarded >= asyncN * 0.8,
    `${guarded}/${asyncN} async file guarded`, guarded);
}

// 13. PATH SCOPE + ATOMICITY
{
  let fileOps = 0, safe = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/writeFileSync|renameSync/.test(src)) {
      fileOps++;
      if (/path\.join|path\.resolve/.test(src)) safe++;
    }
  }
  R(13, 'Path scope + atomicity', safe >= fileOps * 0.8, `${safe}/${fileOps} path.join use karta hai`, safe);
}

// 14. NETWORK TIMEOUT / RETRY
{
  let net = 0, safe = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/execSync|fetch\(|https?\./.test(src)) {
      net++;
      if (/timeout|retry/.test(src)) safe++;
    }
  }
  R(14, 'Network timeout/retry', net === 0 || safe >= net * 0.7, `${safe}/${net} net op guarded`, safe);
}

// 15. MODEL ID/VERSION
{
  let modelOps = 0, versioned = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/new Net\(|NeuralQ|DoubleDQN|DuelingDQN|new PPO\(/.test(src)) {
      modelOps++;
      if (/seed|version|toJSON|manifest/.test(src)) versioned++;
    }
  }
  R(15, 'Model ID/version recorded', modelOps === 0 || versioned >= modelOps * 0.7,
    `${versioned}/${modelOps} model op versioned`, versioned);
}

// 16. PROVENANCE PRESERVED
{
  let dataOps = 0, provenanced = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    if (/readFileSync|readdirSync/.test(src)) {
      dataOps++;
      if (/when:|source|provenance|path\.relative/.test(src)) provenanced++;
    }
  }
  R(16, 'Provenance preserved', provenanced >= dataOps * 0.5, `${provenanced}/${dataOps} file me source`, provenanced);
}

// 17. SEEDS/CONFIG/MANIFESTS
{
  let training = 0, seeded = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    // sirf asli ML training — `.update()` SLAM/brain ka bhi hota hai,
    // woh model training nahi hai (false positive tha).
    if (/trainMSE|trainCE|trainGrad|replay_step/.test(src)) {
      training++;
      if (/seed/.test(src)) seeded++;
    }
  }
  R(17, 'Seeds/config/manifests', training === 0 || seeded >= training * 0.8,
    `${seeded}/${training} training file me seed`, seeded);
}

// 18. BUG FIX = REGRESSION TEST
{
  const notes = fs.existsSync(path.join(ROOT, 'knowledge')) ?
    fs.readdirSync(path.join(ROOT, 'knowledge')).filter(f => f.endsWith('.md')) : [];
  const bugNotes = notes.filter(f => {
    const src = fs.readFileSync(path.join(ROOT, 'knowledge', f), 'utf8');
    return /BUG|bug|asli bug/i.test(src);
  });
  const tests = fs.existsSync(path.join(ROOT, 'tests')) ?
    fs.readdirSync(path.join(ROOT, 'tests')).filter(f => /^test_.*\.js$/.test(f)) : [];
  R(18, 'Bug fix = regression test', bugNotes.length > 0 && tests.length > 0,
    `${bugNotes.length} bug note, ${tests.length} test file`, bugNotes.length);
}

// 19. FEATURE -> REQUIREMENT ID
{
  let reqIds = 0;
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    reqIds += (src.match(/REQ-\d+|spec §\d+|§\d+/g) || []).length;
  }
  R(19, 'Feature -> requirement ID', reqIds > 0, `${reqIds} reference`, reqIds);
}

// 20. NO PLACEHOLDER MARKED DONE
{
  const bad = [];
  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    if (rel === 'tools/rules.js') continue;   // apna pattern apne aap ko na pakde
    const src = fs.readFileSync(fp, 'utf8');
    const lines = stripComments(src);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l) continue;                        // comment line
      if (/TODO|FIXME|XXX|HACK/.test(l) && /done|complete|finished|ho gaya/i.test(l)) {
        bad.push(`${rel}:${i + 1}`);
      }
      if (/throw new Error\(['"]not implemented['"]\)/i.test(l)) {
        bad.push(`${rel}:${i + 1} (stub)`);
      }
    }
  }
  R(20, 'No placeholder marked done', bad.length === 0,
    bad.length ? bad.slice(0, 3).join(', ') : 'koi placeholder nahi', bad.length);
}

// OUTPUT
const passed = results.filter(r => r.ok).length;

if (JSONOUT) {
  console.log(JSON.stringify({ passed, total: results.length, results }, null, 1));
} else {
  console.log('='.repeat(72));
  console.log('ASEI V2.0 §20 - 20 ENGINEERING RULES (automated)');
  console.log('='.repeat(72));
  for (const r of results) {
    console.log(`  ${r.ok ? 'OK ' : 'XX '} ${String(r.rule).padStart(2)}. ${r.name.padEnd(32)} ${r.detail}`);
  }
  console.log('\n' + '='.repeat(72));
  console.log(`  ${passed}/${results.length} rule pass`);
  if (passed < results.length) {
    console.log('\n  fail: ' + results.filter(r => !r.ok).map(r => r.rule + '. ' + r.name).join(' | '));
  }
}

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'rules.json'),
  JSON.stringify({ when: new Date().toISOString(), passed, total: results.length, results }, null, 1));

process.exit(passed === results.length ? 0 : 1);
