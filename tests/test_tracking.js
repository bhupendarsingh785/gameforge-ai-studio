/** test_tracking.js — path tracking (pure pursuit + DWA). */
const { PurePursuit, DWA, wrapAngle } = require('../engine/ai/tracking.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

const line = (n, step) => { const p = []; for (let i = 0; i < n; i++) p.push({ x: i * (step || 2), y: 0 }); return p; };

console.log('=== wrapAngle ===');
{
  ok('0 -> 0', wrapAngle(0) === 0);
  ok('pi -> pi', Math.abs(wrapAngle(Math.PI) - Math.PI) < 1e-9);
  ok('3pi -> pi', Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9);
  ok('hamesha [-pi,pi]', (() => {
    for (let a = -20; a < 20; a += 0.37) { const w = wrapAngle(a); if (w < -Math.PI - 1e-9 || w > Math.PI + 1e-9) return false; }
    return true;
  })());
}

console.log('\n=== pure pursuit ===');
{
  const pp = new PurePursuit({ wheelBase: 2.9, lookAhead: 2.0 });
  const path = line(20);
  const st = { x: 0, y: 1, yaw: 0 };
  for (let i = 0; i < 40; i++) pp.step(st, path, 1.0, 0.1);
  ok('path ki taraf aaya', Math.abs(st.y) < 0.5, 'y=' + st.y.toFixed(3));
  ok('aage badha', st.x > 2, 'x=' + st.x.toFixed(2));
  ok('steer clamp me', Math.abs(pp.steer) <= pp.maxSteer + 1e-9);

  const pp2 = new PurePursuit();
  ok('lookAhead speed se badhta', pp2.lookAheadDist(5) > pp2.lookAheadDist(0));
  ok('khaali path -> null target', pp2.target([], 0, 0) === null);
  ok('khaali path -> 0 steer', pp2.steerTo(0, 0, 0, null) === 0);
}

console.log('\n=== pure pursuit — seedhi line par seedha ===');
{
  const pp = new PurePursuit({ lookAhead: 2 });
  const path = line(20);
  const st = { x: 0, y: 0, yaw: 0 };
  let maxDev = 0;
  for (let i = 0; i < 30; i++) { pp.step(st, path, 1.0, 0.1); maxDev = Math.max(maxDev, Math.abs(st.y)); }
  ok('line par hi raha', maxDev < 0.01, 'maxDev=' + maxDev.toFixed(4));
}

console.log('\n=== DWA ===');
{
  const dwa = new DWA({ maxSpeed: 2, maxOmega: 2, obstacles: () => [] });
  const b = dwa.plan({ x: 0, y: 0, yaw: 0 }, { x: 10, y: 0 }, 0.1);
  ok('aage badhne ka plan', b.v > 0, 'v=' + b.v.toFixed(2));
  ok('seedha (omega chhota)', Math.abs(b.w) < 0.5, 'w=' + b.w.toFixed(2));

  // dynamic window — ek tick me max accel se zyada nahi
  const d2 = new DWA({ maxSpeed: 5, accel: 1.0, obstacles: () => [] });
  const b2 = d2.plan({ x: 0, y: 0, yaw: 0 }, { x: 10, y: 0 }, 0.1);
  ok('dynamic window respect', b2.v <= 1.0 * 0.1 + 1e-9, 'v=' + b2.v.toFixed(3));
}

console.log('\n=== DWA obstacle avoid ===');
{
  const dwa = new DWA({ maxSpeed: 2, maxOmega: 2, obstacles: () => [{ x: 3, y: 0, r: 0.5 }] });
  const st = { x: 0, y: 0, yaw: 0 };
  let maxDev = 0;
  for (let i = 0; i < 60; i++) {
    const b = dwa.plan(st, { x: 10, y: 0 }, 0.1);
    st.x += b.v * Math.cos(st.yaw) * 0.1;
    st.y += b.v * Math.sin(st.yaw) * 0.1;
    st.yaw += b.w * 0.1;
    maxDev = Math.max(maxDev, Math.abs(st.y));
  }
  ok('goal ke paas pahuncha', st.x > 8, 'x=' + st.x.toFixed(2));
  // obstacle ke WAQT muda, phir line par wapas aaya — isliye MAX deviation
  ok('obstacle ke waqt muda', maxDev > 0.5, 'maxDev=' + maxDev.toFixed(2));
  ok('baad me line par wapas', Math.abs(st.y) < maxDev, 'y=' + st.y.toFixed(2));
}

console.log('\n=== edge ===');
{
  const d = new DWA({ obstacles: () => [{ x: 0.1, y: 0, r: 5 }] });   // goal hi block
  const b = d.plan({ x: 0, y: 0, yaw: 0 }, { x: 10, y: 0 }, 0.1);
  ok('blocked goal par crash nahi', isFinite(b.v) && isFinite(b.w));
  const pp = new PurePursuit();
  const s = { x: 0, y: 0, yaw: 0 };
  ok('1-point path crash nahi', (() => { pp.step(s, [{ x: 1, y: 1 }], 1, 0.1); return true; })());
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
