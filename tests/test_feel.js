/** test_feel.js — game feel core (coyote, buffer, variable height, hang). */
const { FeelConfig, Controller } = require('../engine/feel.js');
const P = require('../engine/physics.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

const TICK = 120, DT = 1 / TICK;
const GROUND = [new P.Box(-100, 1.7, 300, 1)];

function mk(cfgOpt, x, y) {
  const cfg = new FeelConfig(Object.assign({ tickRate: TICK }, cfgOpt || {}));
  const b = new P.Body({ x: x || 0, y: y || 0, w: 0.55, h: 1.7 });
  const ctl = new Controller(b, cfg);
  return { b, ctl, cfg };
}
function settle(c) { for (let i = 0; i < 300; i++) c.ctl.step({ jump: false }, GROUND, DT); }
function jumpMax(c, holdTicks, ticks) {
  const y0 = c.b.y; let mh = 0, apex = 0;
  for (let i = 0; i < (ticks || 240); i++) {
    c.ctl.step({ jump: i < holdTicks }, GROUND, DT);
    const h = y0 - c.b.y;
    if (h > mh) { mh = h; apex = i; }
  }
  return { h: mh, apex: apex * DT };
}

console.log('=== config derive ===');
{
  const c = new FeelConfig({ jumpHeight: 1.6, timeToApex: 0.32, tickRate: TICK });
  ok('riseGravity = 2h/t²', Math.abs(c.riseGravity - 2 * 1.6 / (0.32 ** 2)) < 1e-6,
     c.riseGravity.toFixed(2));
  ok('launchSpeed = 2h/t', Math.abs(c.launchSpeed - 2 * 1.6 / 0.32) < 1e-6,
     c.launchSpeed.toFixed(2));
  ok('fall gravity zyada', c.fallGravity > c.riseGravity,
     (c.fallGravity / c.riseGravity).toFixed(2) + 'x');
  ok('coyote = 12 tick', c.coyoteTicks === 12, c.coyoteTicks);
  ok('buffer = 14 tick', c.bufferTicks === 14, c.bufferTicks);
  // tick-based, float nahi
  const c50 = new FeelConfig({ tickRate: 50 });
  ok('50Hz par bhi coyote 0.1s', Math.abs(c50.coyoteTicks / 50 - 0.1) < 0.011,
     c50.coyoteTicks + ' tick');
}

console.log('\n=== jump height (design target) ===');
{
  const c = mk({ apexHang: 1 });     // hang band — pure physics
  settle(c);
  const r = jumpMax(c, 240);
  ok('1.6 m jump (5% tolerance)', Math.abs(r.h - 1.6) / 1.6 < 0.05, r.h.toFixed(2) + ' m');
  ok('apex ~0.32s', Math.abs(r.apex - 0.32) < 0.05, r.apex.toFixed(2) + ' s');
}

console.log('\n=== apex hang ===');
{
  const noHang = mk({ apexHang: 1 }); settle(noHang);
  const withHang = mk({}); settle(withHang);
  const a = jumpMax(noHang, 240), b = jumpMax(withHang, 240);
  ok('hang se zyada unchai', b.h > a.h, a.h.toFixed(2) + ' -> ' + b.h.toFixed(2));
  ok('hang se zyada air time', b.apex > a.apex, a.apex.toFixed(2) + ' -> ' + b.apex.toFixed(2));
}

console.log('\n=== variable height ===');
{
  const full = mk({ apexHang: 1 }); settle(full);
  const tap = mk({ apexHang: 1 }); settle(tap);
  const f = jumpMax(full, 240), t = jumpMax(tap, 1);
  ok('tap chhota hai', t.h < f.h * 0.5, t.h.toFixed(2) + ' vs ' + f.h.toFixed(2));
  ok('tap 15-35%', t.h / f.h > 0.15 && t.h / f.h < 0.35,
     (t.h / f.h * 100).toFixed(0) + '%');
  const mid = mk({ apexHang: 1 }); settle(mid);
  const m = jumpMax(mid, 6);
  ok('beech ka hold beech ki unchai', m.h > t.h && m.h < f.h,
     t.h.toFixed(2) + ' < ' + m.h.toFixed(2) + ' < ' + f.h.toFixed(2));
}

console.log('\n=== coyote time ===');
{
  // zameen chhodne ke baad turant jump — chalna chahiye
  const c = mk({ apexHang: 1 }); settle(c);
  // platform ke kinare par le jao aur girao
  c.b.x = 0; c.b.vx = 0;
  // hawa me le jao (zameen se 0.1m upar)
  c.b.y = -0.05; c.b.onGround = false;
  c.ctl.lastGroundTick = c.ctl.tick;   // abhi zameen chhodi
  let jumped = false;
  for (let i = 0; i < 10; i++) {
    c.ctl.step({ jump: true }, GROUND, DT);
    if (c.b.vy < -5) { jumped = true; break; }
  }
  ok('coyote window me jump chala', jumped);

  // 12 tick ke baad — nahi chalna chahiye
  const c2 = mk({ apexHang: 1 }); settle(c2);
  c2.b.y = -2; c2.b.onGround = false;      // hawa me
  c2.ctl.lastGroundTick = c2.ctl.tick - 20; // 20 tick pehle
  let late = false;
  for (let i = 0; i < 10; i++) {
    c2.ctl.step({ jump: true }, [], DT);
    if (c2.b.vy < -5) { late = true; break; }
  }
  ok('coyote ke baad jump nahi', !late);
}

console.log('\n=== jump buffer ===');
{
  // zameen se THODA upar (0.12m = ~6 tick) — buffer 14 tick zinda rehta hai.
  // (0.5m girne me 38 tick lagte hain, tab buffer khatam ho jaata hai —
  //  woh sahi behaviour hai, test hi galat tha.)
  const c = mk({ apexHang: 1 });
  c.b.y = -0.12; c.b.onGround = false; c.b.vy = 1.5;
  c.ctl.lastGroundTick = -1e9;
  let pressed = false, jumped = false, landedAt = -1;
  for (let i = 0; i < 60; i++) {
    const j = i < 2;              // 2 tick daba kar chhod do
    if (j) pressed = true;
    c.ctl.step({ jump: j }, GROUND, DT);
    if (landedAt < 0 && c.b.onGround) landedAt = i;
    // button pehle hi chhoot gaya tha -> buffered jump SHORT HOP hota hai
    // (vy = -launchSpeed * jumpCut = -4.5). Isliye -3 se check.
    if (c.b.vy < -3) { jumped = true; break; }
  }
  ok('buffer se jump hua (short hop)', pressed && jumped, 'landed tick ' + landedAt);

  // buffer ke BAHAR press — jump nahi hona chahiye
  const c2 = mk({ apexHang: 1 });
  c2.b.y = -1.2; c2.b.onGround = false; c2.b.vy = 1.5;
  c2.ctl.lastGroundTick = -1e9;
  let lateJump = false;
  for (let i = 0; i < 200; i++) {
    c2.ctl.step({ jump: i < 2 }, GROUND, DT);   // bahut pehle press
    if (c2.b.vy < -3) { lateJump = true; break; }
  }
  ok('buffer ke bahar press kaam nahi karta', !lateJump);
}

console.log('\n=== double jump nahi ===');
{
  const c = mk({ apexHang: 1 }); settle(c);
  // jump dabaye rakho — ek hi jump
  let jumps = 0, prevVy = 0;
  for (let i = 0; i < 300; i++) {
    c.ctl.step({ jump: true }, GROUND, DT);
    if (c.b.vy < -8 && prevVy >= -8) jumps++;
    prevVy = c.b.vy;
  }
  ok('ek hi jump (dabaye rakhne par)', jumps <= 1, jumps + ' jump');
}

console.log('\n=== asymmetric gravity ===');
{
  const c = mk({ apexHang: 1 }); settle(c);
  const y0 = c.b.y;
  let riseTicks = 0, fallTicks = 0, apexed = false;
  for (let i = 0; i < 300; i++) {
    c.ctl.step({ jump: true }, GROUND, DT);
    if (!apexed) { riseTicks++; if (c.b.vy > 0) apexed = true; }
    else if (!c.b.onGround) fallTicks++;
  }
  ok('girna tez hai (kam tick)', fallTicks < riseTicks,
     'rise ' + riseTicks + ' fall ' + fallTicks);
}

console.log('\n=== air control ===');
{
  const g = mk({ apexHang: 1 }); settle(g);
  for (let i = 0; i < 60; i++) g.ctl.step({ right: true, jump: false }, GROUND, DT);
  const groundVx = g.b.vx;
  // 60 tick me dono top speed pakad lete hain — isliye SPEED nahi, RATE naapo.
  // 6 tick (0.05s) me kitni speed mili.
  const g2 = mk({ apexHang: 1 }); settle(g2);
  for (let i = 0; i < 6; i++) g2.ctl.step({ right: true, jump: false }, GROUND, DT);
  const groundFast = g2.b.vx;
  const a = mk({ apexHang: 1 }); settle(a);
  a.b.y = -3; a.b.onGround = false;
  for (let i = 0; i < 6; i++) a.ctl.step({ right: true, jump: false }, [], DT);
  ok('zameen par run speed tak', Math.abs(groundVx - g2.cfg.runSpeed) < 0.2,
     groundVx.toFixed(2));
  ok('hawa me accel kam (6 tick me)', a.b.vx < groundFast,
     a.b.vx.toFixed(2) + ' < ' + groundFast.toFixed(2));
}

console.log('\n=== level bounds ===');
{
  // bina bounds — CHHOTI zameen par player kinare se gir jaata hai
  const SMALL = [new P.Box(0, 1.7, 8, 1)];      // sirf x=0..8
  const noB = mk({ apexHang: 1 });
  for (let i = 0; i < 300; i++) noB.ctl.step({ jump: false }, SMALL, DT);
  for (let i = 0; i < 3000; i++) noB.ctl.step({ left: true, jump: false }, SMALL, DT);
  ok('bina bounds kinare se gir sakta', noB.b.y > 3, 'y=' + noB.b.y.toFixed(1));

  // bounds ke saath — andar rehta hai
  const c = mk({ apexHang: 1 }); settle(c);
  c.ctl.bounds = { minX: 0, maxX: 20, maxY: 8 };
  for (let i = 0; i < 3000; i++) c.ctl.step({ left: true, jump: false }, GROUND, DT);
  ok('bounds ke saath andar', c.b.x >= 0 && c.b.y <= 8,
     'x=' + c.b.x.toFixed(2) + ' y=' + c.b.y.toFixed(2));
  ok('left edge par ruka', c.b.x === 0, c.b.x);
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
