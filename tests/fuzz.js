#!/usr/bin/env node
/**
 * fuzz.js — random inputs se crash dhoondho.
 *
 * Kyun: unit test woh test karte hain jo maine socha. Fuzz woh dhoondhta
 * hai jo maine socha hi nahi — NaN, Infinity, khaali array, ulta range,
 * bahut bada number, galat type.
 *
 * Research: **Miller et al. 1990** — "An Empirical Study of the
 * Reliability of UNIX Utilities" (original fuzzing paper).
 * **Hypothesis** (property-based testing) — edge cases khud generate karo.
 *
 *   node tests/fuzz.js [--iter 2000] [--seed 42]
 */
const path = require('path');
const M = {
  physics: require('../engine/physics.js'),
  spatial: require('../engine/spatial.js'),
  ecs: require('../engine/ecs/ecs.js'),
  path: require('../engine/ai/pathfind.js'),
  jps: require('../engine/ai/jps.js'),
  steer: require('../engine/ai/steer.js'),
  planner: require('../engine/ai/planner.js'),
  utility: require('../engine/ai/utility.js'),
  kalman: require('../engine/ai/kalman.js'),
  slam: require('../engine/ai/slam.js'),
  posegraph: require('../engine/ai/posegraph.js'),
  features: require('../engine/vision/features.js'),
  triangulate: require('../engine/vision/triangulate.js'),
  ransac: require('../engine/vision/ransac.js'),
  viseme: require('../engine/viseme.js'),
  determinism: require('../engine/determinism.js'),
  spec: require('../forge/spec.js'),
};

const arg = (n, d) => { const i = process.argv.indexOf(n);
  return i > 0 && process.argv[i + 1] ? +process.argv[i + 1] : d; };
const ITER = arg('--iter', 3000);
const SEED = arg('--seed', 42);

let s = SEED >>> 0;
function rnd() { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }
function ri(a, b) { return Math.floor(rnd() * (b - a + 1)) + a; }

/** "nasty" values — jo asli duniya me aate hain */
const NASTY = [
  0, -0, 1, -1, 0.5, -0.5, 1e-300, -1e-300, 1e300, -1e300,
  Infinity, -Infinity, NaN, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER,
  Number.EPSILON, -Number.EPSILON, 1e-12, 1e12, 255, 256, -32768, 65535
];
const NASTY_STR = ['', ' ', '\n', '\t', 'नमस्ते', 'a'.repeat(10000), '\u0000', '💀', 'ﾊﾞ'];
function pick(a) { return a[ri(0, a.length - 1)]; }

let crashes = 0, hangs = 0, bad = 0;
const seen = new Set();

function trial(name, fn) {
  const t0 = Date.now();
  try {
    fn();
  } catch (e) {
    const key = name + '|' + e.message.slice(0, 60);
    if (!seen.has(key)) {
      seen.add(key);
      crashes++;
      console.log(`  ❌ CRASH [${name}] ${e.message.slice(0, 90)}`);
      console.log(`     ${(e.stack || '').split('\n')[1]?.trim().slice(0, 90)}`);
    }
    return;
  }
  const ms = Date.now() - t0;
  // HANG threshold — 2000ms bahut tight tha. Audit ke load me ek normal
  // call 2518ms le gayi aur false positive aaya. 5000ms asli hang hai.
  if (ms > 5000) { hangs++; console.log(`  ⏱️  HANG [${name}] ${ms} ms`); }
}

console.log('='.repeat(60));
console.log(`FUZZ — ${ITER} iteration, seed ${SEED}`);
console.log('='.repeat(60));

// ── physics ────────────────────────────────────────────────────────
console.log('\n-- physics --');
for (let i = 0; i < ITER; i++) {
  trial('physics.step', () => {
    const b = new M.physics.Body({
      x: rnd() < 0.15 ? pick(NASTY) : rnd() * 100 - 50,
      y: rnd() < 0.15 ? pick(NASTY) : rnd() * 100 - 50,
      w: rnd() < 0.1 ? pick(NASTY) : rnd() * 5,
      h: rnd() < 0.1 ? pick(NASTY) : rnd() * 5
    });
    b.vx = rnd() < 0.15 ? pick(NASTY) : rnd() * 20 - 10;
    b.vy = rnd() < 0.15 ? pick(NASTY) : rnd() * 20 - 10;
    const solids = [];
    for (let k = 0, n = ri(0, 6); k < n; k++)
      solids.push(new M.physics.Box(rnd() * 50, rnd() * 50, rnd() * 5, rnd() * 5));
    const dt = rnd() < 0.15 ? pick(NASTY) : rnd() * 0.1;
    b.step(dt, solids);
    if (!isFinite(b.x) || !isFinite(b.y)) bad++;
  });
}

// ── spatial ────────────────────────────────────────────────────────
console.log('-- spatial --');
for (let i = 0; i < ITER; i++) {
  trial('spatial.near', () => {
    const sh = new M.spatial.SpatialHash(ri(1, 10));
    const items = [];
    for (let k = 0, n = ri(0, 20); k < n; k++)
      items.push({ x: rnd() < 0.1 ? pick(NASTY) : rnd() * 100,
                   y: rnd() < 0.1 ? pick(NASTY) : rnd() * 100,
                   w: rnd() * 5, h: rnd() * 5 });
    sh.build(items);
    sh.near({ x: rnd() < 0.1 ? pick(NASTY) : rnd() * 100,
              y: rnd() * 100, w: rnd() * 5, h: rnd() * 5 });
  });
}

// ── pathfinding ────────────────────────────────────────────────────
console.log('-- pathfinding --');
for (let i = 0; i < Math.floor(ITER / 4); i++) {
  trial('path.findPath', () => {
    const W = ri(1, 25), H = ri(1, 25);
    const g = [];
    for (let y = 0; y < H; y++) {
      const r = [];
      for (let x = 0; x < W; x++) r.push(rnd() < 0.25 ? 1 : 0);
      g.push(r);
    }
    const st = { x: ri(0, W - 1), y: ri(0, H - 1) };
    const gl = { x: ri(0, W - 1), y: ri(0, H - 1) };
    M.path.findPath(g, st, gl, { maxNodes: 500 });
    if (M.jps) M.jps.findPath(g, st, gl, { maxNodes: 500 });
  });
}

// ── kalman ─────────────────────────────────────────────────────────
console.log('-- kalman --');
for (let i = 0; i < ITER; i++) {
  trial('kalman.update', () => {
    const k = new M.kalman.Kalman1D({
      x: rnd() < 0.1 ? pick(NASTY) : rnd() * 10,
      p: rnd() < 0.1 ? pick(NASTY) : rnd() * 5,
      q: rnd() < 0.1 ? pick(NASTY) : rnd() * 0.1,
      r: rnd() < 0.1 ? pick(NASTY) : rnd() * 5
    });
    k.update(rnd() < 0.15 ? pick(NASTY) : rnd() * 20);
    if (!isFinite(k.x)) bad++;
  });
}

// ── pose graph ─────────────────────────────────────────────────────
console.log('-- pose graph --');
for (let i = 0; i < Math.floor(ITER / 8); i++) {
  trial('posegraph.optimize', () => {
    const g = new M.posegraph.PoseGraph({ maxIter: 3 });
    const n = ri(2, 6);
    for (let k = 0; k < n; k++)
      g.addNode(rnd() * 10, rnd() * 10, rnd() * 6 - 3, k === 0);
    for (let k = 0; k < n - 1; k++)
      g.addEdge(k, k + 1, rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 0.5 - 0.25);
    g.optimize();
    const p = g.poses();
    for (const q of p) if (!isFinite(q.x) || !isFinite(q.y)) bad++;
  });
}

// ── vision ─────────────────────────────────────────────────────────
console.log('-- vision --');
for (let i = 0; i < Math.floor(ITER / 8); i++) {
  trial('features.detect', () => {
    const w = ri(1, 40), h = ri(1, 40);
    const px = new Uint8Array(w * h * 4);
    for (let k = 0; k < px.length; k++) px[k] = ri(0, 255);
    M.features.detectMultiScale(px, w, h, { maxCorners: 20, threshold: 1e3, levels: 2 });
  });
}
for (let i = 0; i < Math.floor(ITER / 8); i++) {
  trial('triangulate.point', () => {
    const R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const t = [rnd(), rnd(), rnd()];
    M.triangulate.triangulatePoint(R, t,
      [rnd() * 2 - 1, rnd() * 2 - 1], [rnd() * 2 - 1, rnd() * 2 - 1]);
  });
}
for (let i = 0; i < Math.floor(ITER / 8); i++) {
  trial('ransac', () => {
    const pairs = [];
    for (let k = 0, n = ri(0, 30); k < n; k++)
      pairs.push({ x1: rnd() * 100, y1: rnd() * 100,
                   x2: rnd() * 100, y2: rnd() * 100 });
    M.ransac.ransac(pairs, { threshold: 3, maxIter: 50 });
  });
}

// ── viseme ─────────────────────────────────────────────────────────
console.log('-- viseme --');
for (let i = 0; i < Math.floor(ITER / 4); i++) {
  trial('viseme.fromText', () => {
    const t = rnd() < 0.2 ? pick(NASTY_STR) : 'नमस्ते दोस्त'.slice(0, ri(1, 12));
    M.viseme.fromText(t);
  });
}

// ── determinism ────────────────────────────────────────────────────
console.log('-- determinism --');
for (let i = 0; i < ITER; i++) {
  trial('determinism.hash', () => {
    const bodies = [];
    for (let k = 0, n = ri(0, 5); k < n; k++)
      bodies.push({ x: rnd() < 0.1 ? pick(NASTY) : rnd(),
                    y: rnd() * 10, vx: rnd(), vy: rnd(),
                    onGround: rnd() < 0.5 });
    M.determinism.hashState(bodies);
  });
}

// ── spec ───────────────────────────────────────────────────────────
console.log('-- forge spec --');
for (let i = 0; i < Math.floor(ITER / 8); i++) {
  trial('spec.forgeSpec', () => {
    M.spec.forgeSpec({
      seed: rnd() < 0.2 ? pick(NASTY) : ri(0, 1e6),
      width: rnd() < 0.2 ? pick(NASTY) : ri(4, 60),
      height: rnd() < 0.2 ? pick(NASTY) : ri(4, 30)
    });
  });
}

// ── planner ────────────────────────────────────────────────────────
console.log('-- planner --');
for (let i = 0; i < Math.floor(ITER / 4); i++) {
  trial('planner.plan', () => {
    const PL = M.planner;
    const acts = [
      new PL.Action('a', { p: true }, { q: true }, { cost: 1 }),
      new PL.Action('b', { q: true }, { r: true }, { cost: 1 })
    ];
    const pl = new PL.Planner(acts, { maxNodes: 200 });
    pl.plan(new PL.State({ p: true, q: false, r: false }), { r: true });
  });
}

// ── summary ────────────────────────────────────────────────────────
console.log('\n' + '='.repeat(60));
console.log(`  ${crashes} crash · ${hangs} hang · ${bad} non-finite`);
if (crashes || hangs) process.exit(1);
console.log('  ✅ koi crash nahi');
