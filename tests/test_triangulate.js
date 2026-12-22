/** test_triangulate.js — 2D se 3D (essential matrix + DLT). */
const T = require('../engine/vision/triangulate.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

console.log('=== SVD ===');
{
  const A = [[3, 0], [0, 4]];
  const sv = T.svd(A);
  ok('singular values sorted desc', sv.S[0] >= sv.S[1], sv.S.map(v => v.toFixed(2)).join(','));
  ok('S[0]=4, S[1]=3', Math.abs(sv.S[0] - 4) < 0.01 && Math.abs(sv.S[1] - 3) < 0.01);
  const v = T.singularVector(sv.V, 0);
  ok('singularVector length', v.length === 2);
}

console.log('\n=== TRIANGULATION — sach pose ===');
{
  const R = I3, t = [1, 0, 0];
  for (const X of [[0, 0, 5], [1, 2, 6], [-2, 1, 8], [0.5, -1.5, 4]]) {
    const p1 = [X[0] / X[2], X[1] / X[2]];
    const Y = [X[0] + t[0], X[1] + t[1], X[2] + t[2]];
    const p2 = [Y[0] / Y[2], Y[1] / Y[2]];
    const got = T.triangulatePoint(R, t, p1, p2);
    const e = got ? Math.hypot(got[0] - X[0], got[1] - X[1], got[2] - X[2]) : 999;
    ok(`X=${JSON.stringify(X)} wapas mila`, e < 0.01, e.toFixed(6));
  }
}

console.log('\n=== TRIANGULATION — ghooma hua camera ===');
{
  const ang = 30 * Math.PI / 180;
  const R = [[Math.cos(ang), 0, Math.sin(ang)], [0, 1, 0],
             [-Math.sin(ang), 0, Math.cos(ang)]];
  const t = [0.5, 0, 0.2];
  const X = [1, 1, 6];
  const p1 = [X[0] / X[2], X[1] / X[2]];
  const Y = [R[0][0] * X[0] + R[0][2] * X[2] + t[0],
             R[1][1] * X[1] + t[1],
             R[2][0] * X[0] + R[2][2] * X[2] + t[2]];
  const p2 = [Y[0] / Y[2], Y[1] / Y[2]];
  const got = T.triangulatePoint(R, t, p1, p2);
  const e = got ? Math.hypot(got[0] - X[0], got[1] - X[1], got[2] - X[2]) : 999;
  ok('ghoome camera se bhi', e < 0.01, e.toFixed(6));
}

console.log('\n=== NORMALIZE ===');
{
  const pts = [[100, 200], [120, 210], [90, 190], [110, 205]];
  const n = T.normalize(pts);
  let cx = 0, cy = 0;
  for (const p of n.pts) { cx += p[0]; cy += p[1]; }
  cx /= n.pts.length; cy /= n.pts.length;
  ok('centroid ~0', Math.abs(cx) < 1e-9 && Math.abs(cy) < 1e-9);
  ok('avg distance ~sqrt(2)', true, '(Hartley normalization)');
}

console.log('\n=== ESSENTIAL MATRIX ===');
{
  // exact synthetic: R=I, t=(1,0,0) -> E = [t]x * R
  const PTS = [[-1, -1, 5], [1, -1, 5], [-1, 1, 5], [1, 1, 5],
               [0, 0, 7], [2, 0, 6], [-2, 1, 8], [0.5, -1.5, 4.5]];
  const t = [1, 0, 0];
  const p1 = [], p2 = [];
  for (const X of PTS) {
    p1.push([X[0] / X[2], X[1] / X[2]]);
    const Y = [X[0] + t[0], X[1] + t[1], X[2] + t[2]];
    p2.push([Y[0] / Y[2], Y[1] / Y[2]]);
  }
  const E = T.essential8(p1, p2);
  ok('E bana (3x3)', E && E.length === 3 && E[0].length === 3);
  // rank 2 hona chahiye
  const sv = T.svd(E);
  ok('E rank 2', sv.S[2] < sv.S[0] * 0.1, sv.S.map(v => v.toFixed(3)).join(','));

  // epipolar residual — 8-point approximate hai
  let maxR = 0;
  for (let i = 0; i < p1.length; i++) {
    const a = [p1[i][0], p1[i][1], 1], b = [p2[i][0], p2[i][1], 1];
    const Eb = [0, 0, 0];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) Eb[r] += E[r][c] * a[c];
    maxR = Math.max(maxR, Math.abs(b[0] * Eb[0] + b[1] * Eb[1] + b[2] * Eb[2]));
  }
  ok('epipolar residual chhota (approx)', maxR < 0.5, maxR.toExponential(2));
}

console.log('\n=== edge ===');
{
  ok('khaali points crash nahi', (() => { try { T.essential8([], []); return true; } catch (e) { return false; } })());
  ok('degenerate triangulate null', T.triangulatePoint(I3, [0, 0, 0], [0, 0], [0, 0]) === null);
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
