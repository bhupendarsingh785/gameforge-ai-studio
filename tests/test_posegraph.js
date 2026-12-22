/** test_posegraph.js — pose graph optimization (g2o/GTSAM jaisa). */
const { PoseGraph, between, wrap, solve } = require('../engine/ai/posegraph.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/** Pose ko measurement se aage badhao */
function compose(p, rel) {
  const c = Math.cos(p.th), s = Math.sin(p.th);
  return { x: p.x + c * rel.x - s * rel.y,
           y: p.y + s * rel.x + c * rel.y,
           th: wrap(p.th + rel.th) };
}

console.log('=== helpers ===');
{
  const a = { x: 0, y: 0, th: 0 }, b = { x: 1, y: 2, th: Math.PI / 2 };
  const r = between(a, b);
  ok('between (0,0,0)->(1,2,90)', Math.abs(r.x - 1) < 1e-9 && Math.abs(r.y - 2) < 1e-9);
  const back = compose(a, r);
  ok('compose wapas laata', Math.abs(back.x - b.x) < 1e-9 && Math.abs(back.y - b.y) < 1e-9);
  ok('wrap pi', Math.abs(wrap(3 * Math.PI) - Math.PI) < 1e-9);
}

console.log('\n=== solve ===');
{
  const A = [[2, 0], [0, 4]];
  const x = solve(A, [2, 8]);
  ok('linear solve', Math.abs(x[0] - 1) < 1e-9 && Math.abs(x[1] - 2) < 1e-9, JSON.stringify(x));
  ok('singular -> null', solve([[1, 1], [1, 1]], [1, 1]) === null);
}

console.log('\n=== chi2 ===');
{
  const g = new PoseGraph();
  g.addNode(0, 0, 0, true);
  g.addNode(1, 0, 0);
  g.addEdge(0, 1, 1, 0, 0);          // measurement: 1 m aage
  ok('perfect graph chi2 ~0', g.chi2() < 1e-9, g.chi2().toExponential(2));

  const g2 = new PoseGraph();
  g2.addNode(0, 0, 0, true);
  g2.addNode(1, 0, 0);
  g2.addEdge(0, 1, 1, 0, 0);
  g2.nodes[1].x = 5;                 // graph galat
  ok('galat graph chi2 bada', g2.chi2() > 1, g2.chi2().toFixed(2));
}

console.log('\n=== ASLI TEST — noisy odometry + loop closure ===');
{
  // asli raasta: square, 16 pose
  const T = [];
  for (let i = 0; i < 4; i++) T.push({ x: i, y: 0, th: 0 });
  for (let i = 1; i < 4; i++) T.push({ x: 3, y: i, th: Math.PI / 2 });
  for (let i = 1; i < 4; i++) T.push({ x: 3 - i, y: 3, th: Math.PI });
  for (let i = 1; i < 4; i++) T.push({ x: 0, y: 3 - i, th: -Math.PI / 2 });

  const r = rng(42);
  const noise = (v, e) => v + (r() - 0.5) * 2 * e;

  // 1. NOISY ODOMETRY se initial estimate banao (yahi drift karta hai)
  const g = new PoseGraph();
  g.addNode(T[0].x, T[0].y, T[0].th, true);
  for (let i = 0; i < T.length - 1; i++) {
    const rel = between(T[i], T[i + 1]);
    const m = { x: noise(rel.x, 0.08), y: noise(rel.y, 0.08), th: noise(rel.th, 0.04) };
    const prev = g.nodes[i];
    const next = compose(prev, m);
    g.addNode(next.x, next.y, next.th);
    g.addEdge(i, i + 1, m.x, m.y, m.th);
  }
  // 2. LOOP edge — aakhri se pehla (bina noise: "main yahan wapas aaya")
  const rl = between(T[T.length - 1], T[0]);
  g.addEdge(T.length - 1, 0, rl.x, rl.y, rl.th,
            { type: 'loop', sx: 0.05, sy: 0.05, sth: 0.02 });

  const before = g.poses();
  const chi2Before = g.chi2();
  let errBefore = 0;
  for (let i = 0; i < T.length; i++)
    errBefore += Math.hypot(before[i].x - T[i].x, before[i].y - T[i].y);

  ok('odometry se drift bana', errBefore > 0.1, errBefore.toFixed(2) + ' m total');
  ok('chi2 bada (inconsistent)', chi2Before > 1, chi2Before.toFixed(1));

  g.optimize();
  const after = g.poses();
  const chi2After = g.chi2();
  let errAfter = 0;
  for (let i = 0; i < T.length; i++)
    errAfter += Math.hypot(after[i].x - T[i].x, after[i].y - T[i].y);

  ok('chi2 gira', chi2After < chi2Before, `${chi2Before.toFixed(1)} -> ${chi2After.toFixed(2)}`);
  ok('pose error gira', errAfter < errBefore, `${errBefore.toFixed(2)} -> ${errAfter.toFixed(2)} m`);
  ok('pose error aadhe se kam', errAfter < errBefore * 0.6,
     `${(errAfter / errBefore * 100).toFixed(0)}% bacha`);
  ok('iterate hua', g.iterations > 0, g.iterations + ' iter');
}

console.log('\n=== fixed node ===');
{
  const g = new PoseGraph();
  g.addNode(0, 0, 0, true);
  g.addNode(1, 0, 0);
  g.addEdge(0, 1, 1, 0, 0);
  g.nodes[1].x = 3;
  g.optimize();
  ok('fixed node nahi hila', Math.abs(g.nodes[0].x) < 1e-6, g.nodes[0].x);
  ok('doosra node hila', Math.abs(g.nodes[1].x - 1) < 0.1, g.nodes[1].x.toFixed(3));
}

console.log('\n=== edge ===');
{
  const g = new PoseGraph();
  ok('khaali graph crash nahi', g.optimize() === 0);
  g.addNode(0, 0, 0, true);
  ok('1 node crash nahi', isFinite(g.optimize()));
  const g2 = new PoseGraph();
  g2.addNode(0, 0, 0, true); g2.addNode(1, 0, 0);
  g2.addEdge(0, 1, 0, 0, 0);          // bekaar edge
  ok('zero-measurement crash nahi', isFinite(g2.optimize()));
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
