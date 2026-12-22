/** test_slam.js — EKF-SLAM: pose + map dono ek saath. */
const { EKFSLAM, inverse, wrap } = require('../engine/ai/slam.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

console.log('=== helper ===');
{
  const A = [[2, 0], [0, 4]];
  const Ai = inverse(A);
  ok('inverse sahi', Math.abs(Ai[0][0] - 0.5) < 1e-9 && Math.abs(Ai[1][1] - 0.25) < 1e-9);
  ok('singular -> null', inverse([[1, 1], [1, 1]]) === null);
  ok('wrap pi', Math.abs(wrap(3 * Math.PI) - Math.PI) < 1e-9);
}

console.log('\n=== predict ===');
{
  const s = new EKFSLAM({ q: 0.05, r: 0.2 });
  s.predict(1.0, 0, 1.0);          // seedha 1 m
  const p = s.pose();
  ok('aage badha', Math.abs(p.x - 1) < 1e-9, p.x.toFixed(3));
  ok('y nahi badla', Math.abs(p.y) < 1e-9);
  const u0 = s.poseUncertainty();
  s.predict(1.0, 0, 1.0);
  ok('uncertainty badhi', s.poseUncertainty() > u0);
}

console.log('\n=== naya landmark ===');
{
  const s = new EKFSLAM({ r: 0.2 });
  s.predict(0, 0, 0.1);
  const r = s.update(0, 5, 0);     // 5 m aage
  ok('naya landmark', r && r.new === true);
  ok('sahi jagah', Math.abs(r.x - 5) < 0.01, r.x.toFixed(2));
  ok('map me 1', s.map().length === 1);
  ok('mu bada hua', s.mu.length === 5);
  ok('P bada hua', s.P.length === 5);
}

console.log('\n=== landmark dobara dekhne se pose sudhre ===');
{
  // Pehle CHALO (uncertainty badhe), PHIR dekho (gire).
  // Landmark usi pose se bana tha to zero-innovation update se pose nahi
  // sudharta — woh maths sahi hai, test galat tha.
  const s = new EKFSLAM({ q: 0.1, r: 0.2 });
  s.predict(0, 0, 0.1);
  s.update(0, 5, 0);
  for (let i = 0; i < 20; i++) s.predict(0.1, 0.05, 0.1);
  const uHigh = s.poseUncertainty();
  for (let i = 0; i < 10; i++) s.update(0, 5, 0);
  ok('chalne se uncertainty badhi', uHigh > 1, uHigh.toFixed(3));
  ok('dekhne se girti', s.poseUncertainty() < uHigh,
     `${uHigh.toFixed(4)} -> ${s.poseUncertainty().toFixed(4)}`);
  ok('updates gine', s.updates === 10, s.updates);
}

console.log('\n=== POORA SLAM — circle me ghoomta hua ===');
{
  const truth = [{ id: 0, x: 5, y: 0 }, { id: 1, x: 0, y: 5 },
                 { id: 2, x: -5, y: 0 }, { id: 3, x: 0, y: -5 }];
  const s = new EKFSLAM({ r: 0.3 });   // default q (0.5) — naapa hua
  const r = rng(7);
  let x = 0, y = 0, th = 0;
  for (let i = 0; i < 200; i++) {
    const v = 1.0, w = 0.15, dt = 0.1;
    x += v * Math.cos(th) * dt; y += v * Math.sin(th) * dt; th += w * dt;
    s.predict(v, w, dt);
    for (let k = 0; k < truth.length; k++) {
      const dx = truth[k].x - x, dy = truth[k].y - y;
      s.update(k, Math.hypot(dx, dy) + (r() - 0.5) * 0.3,
               Math.atan2(dy, dx) - th + (r() - 0.5) * 0.05);
    }
  }
  const p = s.pose();
  const perr = Math.hypot(p.x - x, p.y - y);
  ok('pose error < 1 m', perr < 1.0, perr.toFixed(3) + ' m');
  ok('4 landmark mile', s.map().length === 4, s.map().length);

  const m = s.map();
  let e = 0;
  for (const t of truth) { const f = m.find(k => k.id === t.id); if (f) e += Math.hypot(f.x - t.x, f.y - t.y); }
  e /= truth.length;
  // Map error sensor noise se THODA zyada hoga — chalte robot me error
  // jamta hai (loop closure ke bina). 2x noise = theek.
  ok('map error < 2x sensor noise', e < 0.6, e.toFixed(3) + ' m (noise 0.3)');
}

console.log('\n=== edge ===');
{
  const s = new EKFSLAM({ maxLandmarks: 2 });
  s.predict(0, 0, 0.1);
  s.update(0, 5, 0); s.update(1, 5, 1); s.update(2, 5, 2);
  ok('maxLandmarks respect', s.map().length <= 2, s.map().length);

  const s2 = new EKFSLAM();
  ok('range 0 crash nahi', (() => { s2.predict(0, 0, 0.1); s2.update(0, 0, 0); return true; })());

  const s3 = new EKFSLAM();
  ok('khaali map', s3.map().length === 0);
  ok('pose finite', isFinite(s3.pose().x));
}

console.log('\n' + '='.repeat(46));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
