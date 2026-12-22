/** test_association.js — data association (IC/JCBB) + loop closure. */
const { EKFSLAM, chi2 } = require('../engine/ai/slam.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

console.log('=== chi-square ===');
{
  ok('chi2(2)=5.991', Math.abs(chi2(2) - 5.991) < 0.001, chi2(2));
  ok('chi2(4)=9.488', Math.abs(chi2(4) - 9.488) < 0.001, chi2(4));
  ok('chi2(6)=12.592', Math.abs(chi2(6) - 12.592) < 0.001, chi2(6));
  ok('badhta hai', chi2(2) < chi2(4) && chi2(4) < chi2(6));
}

console.log('\n=== INDIVIDUAL COMPATIBILITY (Mahalanobis) ===');
{
  const s = new EKFSLAM({ r: 0.3 });
  s.predict(0, 0, 0.1);
  s.update(0, 5, 0);            // landmark 0 at (5,0)
  ok('sahi jagah match', s.associate(5, 0) === 0);
  ok('thoda noise bhi match', s.associate(5.2, 0.02) === 0);
  ok('bahut door -> null', s.associate(50, 0) === null);
  // Uncertainty zyada ho to gate CHAUDI hoti hai — yahi Mahalanobis ka point.
  // Isliye galat-bearing test ke liye landmark ko pehle well-established karo.
  for (let i = 0; i < 30; i++) s.update(0, 5, 0);
  ok('well-established ke baad galat bearing reject',
     s.associate(5, 1.5) === null, 'uncertainty ab kam hai');
  ok('khaali map -> null', new EKFSLAM().associate(5, 0) === null);
}

console.log('\n=== JOINT COMPATIBILITY ===');
{
  const s = new EKFSLAM({ r: 0.3 });
  s.predict(0, 0, 0.1); s.update(0, 5, 0);
  s.predict(0, 0, 0.1); s.update(1, 5, 1.57);
  const ids = s.associateJoint([{ range: 5, bearing: 0 }, { range: 5, bearing: 1.57 }]);
  ok('dono match', ids[0] === 0 && ids[1] === 1, JSON.stringify(ids));
  const ids2 = s.associateJoint([{ range: 5, bearing: 0 }, { range: 50, bearing: 0 }]);
  ok('kharab wala null', ids2[0] === 0 && ids2[1] === null, JSON.stringify(ids2));
  ok('khaali -> []', s.associateJoint([]).length === 0);
}

console.log('\n=== ASLI ROBOT — ID pata nahi ===');
{
  const truth = [{ x: 5, y: 0 }, { x: 0, y: 5 }, { x: -5, y: 0 }, { x: 0, y: -5 }];
  const s = new EKFSLAM({ r: 0.3 });
  const r = rng(7);
  let x = 0, y = 0, th = 0;
  for (let i = 0; i < 200; i++) {
    const v = 1.0, w = 0.15, dt = 0.1;
    x += v * Math.cos(th) * dt; y += v * Math.sin(th) * dt; th += w * dt;
    s.predict(v, w, dt);
    const obs = [];
    for (const t of truth) {
      const dx = t.x - x, dy = t.y - y, d = Math.hypot(dx, dy);
      if (d < 12) obs.push({ range: d + (r() - 0.5) * 0.3, bearing: Math.atan2(dy, dx) - th + (r() - 0.5) * 0.05 });
    }
    const ids = s.associateJoint(obs);
    obs.forEach((o, k) => {
      if (ids[k] !== null && ids[k] !== undefined) s.update(ids[k], o.range, o.bearing);
      else s.update(s.nextId++, o.range, o.bearing);
    });
  }
  ok('landmark duplicate nahi', s.map().length === 4, s.map().length + ' (4 asli)');
  const p = s.pose();
  ok('pose error < 1 m', Math.hypot(p.x - x, p.y - y) < 1, Math.hypot(p.x - x, p.y - y).toFixed(2));
}

console.log('\n=== LOOP CLOSURE ===');
{
  const s = new EKFSLAM({ r: 0.3 });
  s.predict(0, 0, 0.1);
  s.update(0, 5, 0);
  // 40 step chalo — gap banao
  for (let i = 0; i < 40; i++) s.predict(0.1, 0, 0.1);
  ok('step badhta (predict se)', s.step === 41, s.step);
  const before = { x: s.pose().x, y: s.pose().y };
  const lp = s.closeLoop(5, 0);
  ok('loop detect hua', lp !== null && lp.id === 0, lp && lp.id);
  ok('gap > 30', lp && lp.gap > 30, lp && lp.gap);
  ok('pose SUDHRA', lp && lp.corrected > 0.01, lp && lp.corrected.toFixed(3));
  ok('loops gine', s.loops === 1, s.loops);

  // gap chhota ho to loop nahi
  const s2 = new EKFSLAM({ r: 0.3 });
  s2.predict(0, 0, 0.1); s2.update(0, 5, 0);
  s2.predict(0.1, 0, 0.1);
  ok('chhota gap -> loop nahi', s2.closeLoop(5, 0) === null);
}

console.log('\n=== edge ===');
{
  const s = new EKFSLAM();
  ok('khaali par closeLoop null', s.closeLoop(5, 0) === null);
  ok('step 0 se shuru', s.step === 0);
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
