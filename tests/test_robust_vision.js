/** test_robust_vision.js — robust kernel + sparse solver + visual features. */
const { PoseGraph, between, pcg, KERNELS } = require('../engine/ai/posegraph.js');
const F = require('../engine/vision/features.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function compose(p, rel) { const c = Math.cos(p.th), s = Math.sin(p.th);
  return { x: p.x + c * rel.x - s * rel.y, y: p.y + s * rel.x + c * rel.y, th: ((p.th + rel.th + Math.PI) % (2 * Math.PI)) - Math.PI }; }

console.log('=== SPARSE SOLVER (PCG) ===');
{
  const A = [[4, 1, 0], [1, 3, 1], [0, 1, 2]], b = [1, 2, 3];
  const x = pcg(A, b, { tol: 1e-12 });
  const chk = A.map(row => row.reduce((s, v, i) => s + v * x[i], 0));
  ok('A*x = b', chk.every((v, i) => Math.abs(v - b[i]) < 1e-6), chk.map(v => v.toFixed(3)).join(','));
  ok('khaali b -> 0', pcg([[1]], [0])[0] === 0);

  // bada sparse — 30x30 tridiagonal
  const n = 30, M = [], bb = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(n).fill(0);
    row[i] = 4; if (i > 0) row[i - 1] = -1; if (i < n - 1) row[i + 1] = -1;
    M.push(row); bb.push(1);
  }
  const xs = pcg(M, bb, { tol: 1e-10 });
  const c2 = M.map(row => row.reduce((s, v, i) => s + v * xs[i], 0));
  ok('30x30 sparse solve', c2.every(v => Math.abs(v - 1) < 1e-6), 'residual < 1e-6');
}

console.log('\n=== ROBUST KERNELS ===');
{
  ok('none = 1', KERNELS.none(100, 1) === 1);
  ok('huber chhote error par 1', KERNELS.huber(0.5, 1) === 1);
  ok('huber bade par girta', KERNELS.huber(10, 1) < 0.2, KERNELS.huber(10, 1).toFixed(3));
  ok('cauchy chhote par ~1', KERNELS.cauchy(0.01, 1) > 0.99);
  ok('cauchy bade par tez girta', KERNELS.cauchy(10, 1) < 0.02, KERNELS.cauchy(10, 1).toFixed(4));
  ok('cauchy huber se tez', KERNELS.cauchy(5, 1) < KERNELS.huber(5, 1));
}

console.log('\n=== OUTLIER LOOP EDGE — kernel ka asli fayda ===');
{
  const T = [];
  for (let i = 0; i < 4; i++) T.push({ x: i, y: 0, th: 0 });
  for (let i = 1; i < 4; i++) T.push({ x: 3, y: i, th: Math.PI / 2 });
  for (let i = 1; i < 4; i++) T.push({ x: 3 - i, y: 3, th: Math.PI });
  for (let i = 1; i < 4; i++) T.push({ x: 0, y: 3 - i, th: -Math.PI / 2 });

  function run(kernel) {
    const r = rng(42), noise = (v, e) => v + (r() - 0.5) * 2 * e;
    const g = new PoseGraph({ kernel, kernelK: 1.0 });
    g.addNode(T[0].x, T[0].y, T[0].th, true);
    for (let i = 0; i < T.length - 1; i++) {
      const rel = between(T[i], T[i + 1]);
      const m = { x: noise(rel.x, 0.08), y: noise(rel.y, 0.08), th: noise(rel.th, 0.04) };
      const nx = compose(g.nodes[i], m); g.addNode(nx.x, nx.y, nx.th);
      g.addEdge(i, i + 1, m.x, m.y, m.th);
    }
    const rl = between(T[T.length - 1], T[0]);
    g.addEdge(T.length - 1, 0, rl.x, rl.y, rl.th, { type: 'loop', sx: 0.05, sy: 0.05, sth: 0.02 });
    g.addEdge(5, 10, 5.0, 5.0, 0.8, { type: 'loop', sx: 0.05, sy: 0.05, sth: 0.02 });  // GALAT
    g.optimize();
    let e = 0; const p = g.poses();
    for (let i = 0; i < T.length; i++) e += Math.hypot(p[i].x - T[i].x, p[i].y - T[i].y);
    return { err: e, out: g.outliers };
  }
  const none = run('none'), cauchy = run('cauchy');
  ok('bina kernel outlier se bigadta', none.err > 5, none.err.toFixed(1) + ' m');
  ok('cauchy se bachta', cauchy.err < none.err * 0.5,
     `${none.err.toFixed(1)} -> ${cauchy.err.toFixed(1)} m`);
  ok('cauchy outliers down-weight karta', cauchy.out > 0, cauchy.out);
}

console.log('\n=== VISUAL — Harris corners ===');
{
  const w = 100, h = 100, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = 20; px[i * 4 + 1] = 20; px[i * 4 + 2] = 20; px[i * 4 + 3] = 255; }
  const box = (x0, y0, s) => { for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) { const i = (y * w + x) * 4; px[i] = 240; px[i + 1] = 240; px[i + 2] = 240; } };
  box(20, 20, 15); box(60, 60, 15); box(70, 20, 10);

  const kps = F.detectAndDescribe(px, w, h, { maxCorners: 50, threshold: 1e3 });
  ok('corners mile', kps.length > 0, kps.length);
  ok('har corner par descriptor', kps.every(k => k.desc && k.desc.length === 32));
  ok('corner box ke paas', kps.some(k => Math.abs(k.x - 20) < 4 && Math.abs(k.y - 20) < 4));
}

console.log('\n=== VISUAL — descriptor + match ===');
{
  const w = 80, h = 80, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = 10; px[i * 4 + 1] = 10; px[i * 4 + 2] = 10; px[i * 4 + 3] = 255; }
  for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) { const i = (y * w + x) * 4; px[i] = 250; px[i + 1] = 250; px[i + 2] = 250; }
  const kps = F.detectAndDescribe(px, w, h, { maxCorners: 20, threshold: 1e3 });
  ok('self-match sab', F.match(kps, kps).length === kps.length, F.match(kps, kps).length + '/' + kps.length);
  ok('khud se hamming 0', F.hamming(kps[0].desc, kps[0].desc) === 0);
  ok('alag descriptor alag', kps.length < 2 || F.hamming(kps[0].desc, kps[1].desc) > 0);

  // hamming properties
  const a = new Uint8Array(32), b = new Uint8Array(32).fill(255);
  ok('hamming 0 vs 255 = 256', F.hamming(a, b) === 256, F.hamming(a, b));
}


console.log('\n=== SPATIAL SPREADING — cluster rokta hai ===');
{
  const w = 120, h = 160, px = new Uint8Array(w * h * 4);
  let sd = 99;
  const rnd = () => { sd ^= sd << 13; sd >>>= 0; sd ^= sd >> 17; sd ^= sd << 5; sd >>>= 0; return sd / 4294967296; };
  for (let i = 0; i < w * h; i++) { const v = 20 + rnd() * 30; px[i*4]=v; px[i*4+1]=v; px[i*4+2]=v; px[i*4+3]=255; }
  for (let y = 10; y < 50; y++) for (let x = 10; x < 50; x++) { const i=(y*w+x)*4; px[i]=230; px[i+1]=230; px[i+2]=230; }
  for (const b of [[80,20],[30,100],[90,120],[60,70]]) {
    for (let y = b[1]; y < b[1]+12; y++) for (let x = b[0]; x < b[0]+12; x++) {
      if (x>=w||y>=h) continue; const i=(y*w+x)*4; px[i]=240; px[i+1]=240; px[i+2]=240;
    }
  }
  const cl = F.detectAndDescribe(px, w, h, { maxCorners: 40, threshold: 5e3, spread: false });
  const sp = F.detectAndDescribe(px, w, h, { maxCorners: 40, threshold: 5e3, spread: true });
  function bk(kps) { const b = {}; for (const k of kps) b[Math.floor(k.y / 20)] = 1; return Object.keys(b).length; }
  ok('spread se zyada jagah cover', bk(sp) >= bk(cl), bk(cl) + ' -> ' + bk(sp) + ' y-buckets');
  ok('spread count respect', sp.length <= 40, sp.length);
}

console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
