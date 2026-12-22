/** test_tickrate.js — tick rate badalne se feel nahi badalni chahiye. */
const P = require('../engine/physics.js');
const { FeelConfig, Controller } = require('../engine/feel.js');
const D = require('../engine/determinism.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

/** Ek jump chalao diye gaye tick rate par */
function jumpAt(hz, opts) {
  const cfg = new FeelConfig(Object.assign({
    tickRate: hz, jumpHeight: 1.6, timeToApex: 0.32, apexHang: 1
  }, opts || {}));
  const b = new P.Body({ x: 0, y: 0, w: 0.55, h: 1.7 });
  const c = new Controller(b, cfg);
  const s = [new P.Box(-50, 1.7, 100, 1)];
  const dt = 1 / hz;
  for (let i = 0; i < hz * 3; i++) c.step({ jump: false }, s, dt);
  const y0 = b.y; let mx = 0;
  for (let i = 0; i < hz * 2; i++) { c.step({ jump: true }, s, dt); mx = Math.max(mx, y0 - b.y); }
  return mx;
}

console.log('=== jump height HAR tick rate par same ===');
{
  const target = 1.6;
  for (const hz of [30, 60, 120, 240]) {
    const h = jumpAt(hz);
    const err = Math.abs(h - target) / target;
    ok(`${hz} Hz par jump ${h.toFixed(3)} m`, err < 0.01,
       (err * 100).toFixed(2) + '% error (1% se kam)');
  }
  // sab ek doosre se bhi milte hain
  const hs = [30, 60, 120, 240].map(jumpAt);
  const spread = (Math.max(...hs) - Math.min(...hs)) / target;
  ok('rate ke beech 1% se kam farak', spread < 0.01,
     (spread * 100).toFixed(2) + '%');
}

console.log('\n=== coyote/buffer time HAR rate par same ===');
{
  for (const hz of [30, 60, 120, 240]) {
    const c = new FeelConfig({ tickRate: hz });
    const coyoteMs = c.coyoteTicks / hz * 1000;
    const bufferMs = c.bufferTicks / hz * 1000;
    ok(`${hz} Hz coyote ~100ms`, Math.abs(coyoteMs - 100) < 20, coyoteMs.toFixed(0) + ' ms');
    ok(`${hz} Hz buffer ~120ms`, Math.abs(bufferMs - 120) < 20, bufferMs.toFixed(0) + ' ms');
  }
}

console.log('\n=== determinism har rate par ===');
{
  for (const hz of [30, 60, 120, 240]) {
    const dt = 1 / hz;
    const setup = () => {
      const b = new P.Body({ x: 2, y: 0, w: 0.55, h: 1.7 });
      const c = new Controller(b, new FeelConfig({ tickRate: hz }));
      const s = [new P.Box(-50, 1.7, 100, 1)];
      return { state: () => ({ bodies: [b] }), step: (d, i) => c.step(i, s, d) };
    };
    const inp = [];
    for (let i = 0; i < hz; i++) inp.push({ right: i % 3 === 0, jump: i % 7 === 0 });
    const r = D.verify(setup, inp, dt);
    ok(`${hz} Hz deterministic`, r.ok, r.msg);
  }
}

console.log('\n=== tap hop har rate par (TIME-based) ===');
{
  // Tap = 50 ms hold. Pehle "1 tick" tha — 30 Hz par 33 ms, 240 Hz par 4 ms,
  // isliye tap hop rate se badalta tha (36% vs 22%). Ab TIME naapte hain.
  const pcts = [];
  for (const hz of [30, 60, 120, 240]) {
    const cfg = new FeelConfig({ tickRate: hz, jumpHeight: 1.6, timeToApex: 0.32, apexHang: 1 });
    const dt = 1 / hz;
    const run = (holdSec) => {
      const b = new P.Body({ x: 0, y: 0, w: 0.55, h: 1.7 });
      const c = new Controller(b, cfg);
      const s = [new P.Box(-50, 1.7, 100, 1)];
      for (let i = 0; i < hz * 3; i++) c.step({ jump: false }, s, dt);
      const y0 = b.y; let mx = 0;
      const ht = Math.max(1, Math.round(holdSec * hz));
      for (let i = 0; i < hz * 2; i++) { c.step({ jump: i < ht }, s, dt); mx = Math.max(mx, y0 - b.y); }
      return mx;
    };
    const pct = run(0.05) / run(1.0) * 100;
    pcts.push(pct);
    ok(`${hz} Hz tap hop ${pct.toFixed(0)}%`, pct > 15 && pct < 60, pct.toFixed(0) + '%');
  }
  const spread = Math.max(...pcts) - Math.min(...pcts);
  ok('rate ke beech 10 point se kam farak', spread < 10, spread.toFixed(1) + ' point');
}

console.log('\n' + '='.repeat(46));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
