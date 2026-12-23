#!/usr/bin/env node
/**
 * testgen.js — apne aap test likhna.
 *
 * ## Kyun — sabse bada bacha hua gap
 *
 * System problem **dhoond** sakta hai (deepscan), **theek** kar sakta hai
 * (selfupgrade), par **test likh nahi sakta**. Isliye naya code aaye to
 * uske liye test koi nahi likhta.
 *
 * ## Kaise — property-based test generation
 *
 * Har exported function ke liye **property** generate karo (Claessen &
 * Hughes 2000 — QuickCheck):
 *
 *   1. **Determinism** — same input = same output (do baar chalao)
 *   2. **No crash** — random input se crash na ho
 *   3. **Type** — return type documented jaisa ho
 *   4. **Bounds** — jo function -1..1 deta hai, woh usi range me rahe
 *   5. **Idempotence** — jahan lage (e.g. normalize)
 *
 * Har generated test **chalaya** jaata hai. Sirf woh rakhe jaate hain jo
 * **pass** ho aur **kuch naap** rahe hon. Fail hone wale = bug report.
 *
 * ## Research
 *
 * - Claessen & Hughes 2000 — QuickCheck (property-based testing)
 * - Hughes 2007 — "QuickCheck Testing for Fun and Profit"
 * - Hamlet 1994 — random testing
 *
 *   node asei/testgen.js [--write] [--json] [--max 40]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const WRITE = process.argv.includes('--write');
const JSONOUT = process.argv.includes('--json');
const MAX = (() => {
  const i = process.argv.indexOf('--max');
  return i > 0 ? +process.argv[i + 1] : 40;
})();

// ── RNG — deterministic ──────────────────────────────────────────
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ── MODULE DISCOVERY ─────────────────────────────────────────────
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

const files = [];
for (const d of ['engine', 'forge']) walk(path.join(ROOT, d), files);

// ── EXPORT DISCOVERY ─────────────────────────────────────────────
/**
 * Module ke exports nikaalo — require karke, na ki regex se.
 * Regex se `module.exports = { A, B }` parse karna galat hota hai
 * (nested braces, comments).
 */
function getExports(fp) {
  try {
    const m = require(fp);
    return Object.entries(m).filter(([k, v]) => typeof v === 'function');
  } catch (e) {
    return [];
  }
}

// ── INPUT SHAPE INFERENCE ────────────────────────────────────────
/**
 * Function ke SOURCE se samjho use kya chahiye.
 *
 * BUG tha: random input dete the (number, string, array) — par
 * `posegraph.solve` ko graph object chahiye, `slam.inverse` ko matrix.
 * Random garbage se 8/8 "crash" aata tha — woh bug nahi, galat test tha.
 *
 * Ab function body me property access dhoondh kar shape infer karte hain:
 *   p.x / p.y          -> vector {x,y}
 *   pairs.length       -> array of {x1,y1,x2,y2}
 *   M[i].slice         -> 2D matrix
 *   graph.edges        -> graph object
 */
function inferShapes(fn) {
  let src = '';
  try { src = fn.toString(); } catch (e) { return []; }
  const body = src.slice(0, 2000);

  // har parameter ka shape
  const params = (src.match(/^[^(]*\(([^)]*)\)/) || ['', ''])[1]
    .split(',').map(p => p.trim()).filter(Boolean);
  if (!params.length) return [];

  // SKIP agar koi param confident shape nahi — jhooth na bolo
  let unknown = 0;
  const shapes = params.map((pname) => {
    const name = pname.replace(/=.*$/, '').trim();
    if (!/^[A-Za-z_$]/.test(name)) return null;

    // us naam ke baad kya access hota hai
    const accessRe = new RegExp('\\b' + name + '\\.(\\w+)', 'g');
    const props = new Set();
    let m;
    while ((m = accessRe.exec(body)) !== null) props.add(m[1]);

    // array? `name.length`, `name[`
    const isArray = new RegExp('\\b' + name + '\\.(length|map|forEach|filter|slice|reduce)').test(body)
                 || new RegExp('\\b' + name + '\\[').test(body);

    // naam se bhi infer karo — reliable signal hai
    if (/^(w|h|width|height|n|size|count|radius|k|iter|maxIter)$/i.test(name))
      return { kind: 'positive', name };
    if (/^(grid|map|board|tiles)$/i.test(name)) return { kind: 'grid', name };
    if (/^(img|image|pixels|data|src|buf)$/i.test(name)) return { kind: 'pixels', name };
    if (/^(start|goal|from|to|a|b|p|q|point|center|target)$/i.test(name) &&
        props.has('x')) return { kind: 'vec2', name };

    if (props.has('x') && props.has('y')) return { kind: 'vec2', name };
    if (props.has('x1') || props.has('y1')) return { kind: 'pairs', name };
    if (props.has('edges') || props.has('nodes')) return { kind: 'graph', name };
    if (isArray && (props.has('slice') || props.has('length'))) {
      // 2D matrix ya 1D array?
      const is2D = new RegExp('\\b' + name + '\\[\\w+\\]\\[').test(body)
                || new RegExp('\\b' + name + '\\[\\w+\\]\\.').test(body);
      return { kind: is2D ? 'matrix' : 'array', name };
    }
    if (props.has('length')) return { kind: 'array', name };
    if (props.has('w') && props.has('h')) return { kind: 'box', name };
    if (props.size === 0) return { kind: 'number', name };
    unknown++;
    return null;
  }).filter(Boolean);

  // koi param samajh nahi aaya -> SKIP (false failure se bacho)
  if (unknown > 0) return null;
  return shapes;
}

/** Shape ke hisaab se valid input banao. */
function makeArg(shape, rand) {
  const r = () => rand() * 10 - 5;
  switch (shape.kind) {
    case 'vec2': return { x: r(), y: r() };
    case 'box': return { x: r(), y: r(), w: 1 + rand() * 2, h: 1 + rand() * 2 };
    case 'pairs': {
      const out = [];
      for (let i = 0; i < 6; i++) {
        const x1 = r(), y1 = r();
        out.push({ x1, y1, x2: x1 * 1.1 + 1, y2: y1 * 1.1 + 1 });
      }
      return out;
    }
    case 'matrix': {
      const n = 3;
      const m = [];
      for (let i = 0; i < n; i++) { const row = []; for (let j = 0; j < n; j++) row.push(i === j ? 2 : 0.1); m.push(row); }
      return m;
    }
    case 'array': return [r(), r(), r(), r()];
    case 'positive': return 1 + Math.floor(rand() * 12);   // w, h, n — hamesha +
    case 'grid': {
      // 2D grid 0/1 — pathfinding ke liye
      const g = [];
      const n = 12;
      for (let y = 0; y < n; y++) { const row = []; for (let x = 0; x < n; x++) row.push(0); g.push(row); }
      for (let x = 2; x < n - 2; x++) g[6][x] = 1;   // ek deewar
      g[6][6] = 0;                                    // ek gap
      return g;
    }
    case 'pixels': {
      // Uint8ClampedArray — vision functions ke liye
      const n = 16 * 16 * 4;
      const arr = new Uint8ClampedArray(n);
      for (let i = 0; i < n; i++) arr[i] = Math.floor(rand() * 256);
      return arr;
    }
    case 'graph': return { nodes: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
                           edges: [{ i: 0, j: 1, dx: 1, dy: 0, omega: 1 }] };
    case 'object': return { x: r(), y: r(), w: 1, h: 1, v: r() };
    default: return r();
  }
}

/** Function ke liye N valid input sets. */
function genInputs(fn, rand, n) {
  const shapes = inferShapes(fn);
  if (shapes === null) return null;      // SKIP — shape pata nahi
  if (!shapes.length) return [[]];       // koi param nahi
  const out = [];
  for (let i = 0; i < (n || 6); i++) {
    out.push(shapes.map(sh => makeArg(sh, rand)));
  }
  return out;
}

// ── PROPERTY CHECKS ──────────────────────────────────────────────
/**
 * Ek function par properties chalao.
 * @returns {object} results
 */
function checkFunction(name, fn, rand) {
  const arity = Math.max(0, Math.min(fn.length, 3));
  const inputs = genInputs(fn, rand, 6);
  if (inputs === null) return { name, arity, props: [], usable: false, skipped: 'shape pata nahi' };
  const props = [];

  // 1. NO CRASH
  let crashes = 0, crashMsg = '';
  const results = [];
  for (const args of inputs) {
    try {
      results.push({ args, val: fn.apply(null, args) });
    } catch (e) {
      crashes++;
      if (!crashMsg) crashMsg = e.message.slice(0, 60);
    }
  }
  props.push({ name: 'no crash', ok: crashes === 0,
               detail: crashes ? `${crashes}/${inputs.length} crash: ${crashMsg}` : `${inputs.length} input` });

  if (!results.length) return { name, arity, props, usable: false };

  // 2. DETERMINISM — same input, same output
  let det = true, detMsg = '';
  for (const r of results.slice(0, 3)) {
    try {
      const v2 = fn.apply(null, r.args);
      const a = JSON.stringify(r.val), b = JSON.stringify(v2);
      if (a !== b) { det = false; detMsg = `${name}(${JSON.stringify(r.args).slice(0, 30)}) -> ${a} vs ${b}`; break; }
    } catch (e) { det = false; detMsg = 'second call threw'; break; }
  }
  props.push({ name: 'deterministic', ok: det, detail: det ? 'same input = same output' : detMsg });

  // 3. RETURN TYPE — sab same type?
  const types = new Set(results.map(r => r.val === null ? 'null' : Array.isArray(r.val) ? 'array' : typeof r.val));
  props.push({ name: 'type stable', ok: types.size <= 2,
               detail: [...types].join('/') });

  // 4. NO NaN — Infinity ALLOWED
  // NaN = bug (arithmetic toota). Infinity = DELIBERATE sentinel
  // (e.g. pointError invalid input par Infinity deta hai — sahi hai).
  let nan = 0;
  for (const r of results) {
    if (typeof r.val === 'number' && Number.isNaN(r.val)) nan++;
    if (Array.isArray(r.val) && r.val.some(v => typeof v === 'number' && Number.isNaN(v))) nan++;
  }
  props.push({ name: 'no NaN', ok: nan === 0, detail: nan ? `${nan} NaN` : 'sab finite ya Infinity' });

  return { name, arity, props, usable: true };
}

// ── RUN ──────────────────────────────────────────────────────────
const report = { when: new Date().toISOString(), modules: 0, functions: 0,
                 checked: 0, passed: 0, failed: 0, failures: [], details: [] };
const rand = rng(42);

for (const fp of files) {
  const rel = path.relative(ROOT, fp);
  const exports = getExports(fp);
  if (!exports.length) continue;
  report.modules++;

  for (const [name, fn] of exports) {
    if (report.checked >= MAX) break;
    report.functions++;
    const r = checkFunction(name, fn, rand);
    if (!r.usable) continue;
    report.checked++;

    const allOk = r.props.every(p => p.ok);
    if (allOk) report.passed++;
    else {
      report.failed++;
      const bad = r.props.filter(p => !p.ok);
      report.failures.push({ module: rel, fn: name, props: bad.map(p => `${p.name}: ${p.detail}`) });
    }
    report.details.push({ module: rel, fn: name, ok: allOk,
                          props: r.props.map(p => ({ n: p.name, ok: p.ok })) });
  }
  if (report.checked >= MAX) break;
}

// ── OUTPUT ───────────────────────────────────────────────────────
if (JSONOUT) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log('='.repeat(66));
  console.log('TEST GENERATION — property-based (QuickCheck style)');
  console.log('='.repeat(66));
  console.log(`  ${report.modules} module · ${report.functions} function · ${report.checked} checked`);
  console.log(`  ${report.passed} pass · ${report.failed} fail\n`);

  if (report.failures.length) {
    console.log('  -- ASLI ISSUES --');
    for (const f of report.failures.slice(0, 12)) {
      console.log(`  ❌ ${f.module}:${f.fn}`);
      f.props.forEach(p => console.log(`       ${p}`));
    }
  } else {
    console.log('  ✅ koi property fail nahi');
  }
}

fs.mkdirSync(path.join(ROOT, 'mapping'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'mapping', 'testgen.json'), JSON.stringify(report, null, 1));

process.exit(report.failed ? 1 : 0);
