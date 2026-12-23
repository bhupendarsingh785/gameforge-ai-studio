/** test_slam_longrun.js — lambi run par SLAM drift + duplicate landmarks. */
const { EKFSLAM, chi2 } = require('../engine/ai/slam.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }
function rng(s0) { let s = s0 >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

const TRUTH = [{ id: 0, x: 4, y: 0 }, { id: 1, x: 0, y: 4 },
               { id: 2, x: -4, y: 0 }, { id: 3, x: 0, y: -4 }];

function run(steps, seed) {
  const s = new EKFSLAM({ r: 0.3 });
  const r = rng(seed || 7);
  let x = 0, y = 0, th = 0;
  for (let i = 1; i <= steps; i++) {
    const v = 1.0, w = 0.15, dt = 0.1;
    x += v * Math.cos(th) * dt; y += v * Math.sin(th) * dt; th += w * dt;
    s.predict(v, w, dt);
    const obs = [];
    for (const t of TRUTH) {
      const dx = t.x - x, dy = t.y - y, d = Math.hypot(dx, dy);
      if (d < 12) obs.push({
        range: d + (r() - 0.5) * 0.3,
        bearing: Math.atan2(dy, dx) - th + (r() - 0.5) * 0.05
      });
    }
    const ids = s.associateJoint(obs);
    for (let k = 0; k < obs.length; k++) {
      if (ids[k] !== null && ids[k] !== undefined) s.update(ids[k], obs[k].range, obs[k].bearing);
      else s.update(s.nextId++, obs[k].range, obs[k].bearing);
    }
  }
  const p = s.pose();
  return { err: Math.hypot(p.x - x, p.y - y), lm: s.map().length };
}

console.log('=== LAMBI RUN — drift ===');
{
  // BUG tha: 260 step par pose error 28 m aur 14 landmark (4 asli).
  // Wajah: ek landmark do observations se match ho sakta tha (mutual
  // exclusion nahi thi) -> duplicate landmarks -> drift.
  const r200 = run(200), r260 = run(260), r400 = run(400), r600 = run(600);
  ok('200 step error < 3 m', r200.err < 3, r200.err.toFixed(2) + ' m');
  ok('260 step error < 3 m', r260.err < 3, r260.err.toFixed(2) + ' m');
  ok('400 step error < 3 m', r400.err < 3, r400.err.toFixed(2) + ' m');
  ok('600 step error < 3 m', r600.err < 3, r600.err.toFixed(2) + ' m');
  // 4 asli hain; thoda duplicate chalega, par 10 se zyada nahi
  ok('landmarks 8 se kam', r400.lm <= 8, r400.lm + ' (4 asli)');
  ok('600 par bhi bharta nahi', r600.lm <= 8, r600.lm);
}

console.log('\n=== MUTUAL EXCLUSION ===');
{
  // do observations ek hi landmark par claim na karein
  const s = new EKFSLAM({ r: 0.3 });
  s.predict(0.1, 0, 0.1);
  s.update(0, 4, 0);           // landmark 0
  s.update(1, 4.01, 0.001);    // landmark 1 — bilkul paas
  const ids = s.associateJoint([{ range: 4, bearing: 0 }, { range: 4.01, bearing: 0.001 }]);
  const nonNull = ids.filter(i => i !== null && i !== undefined);
  const unique = new Set(nonNull);
  ok('do obs, do alag id', unique.size === nonNull.length,
     JSON.stringify(ids));
}

console.log('\n=== GATE TUNING ===');
{
  // 1.3x gate — naapa hua best
  const r = run(300);
  ok('300 step theek', r.err < 3, r.err.toFixed(2) + ' m, ' + r.lm + ' lm');
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
