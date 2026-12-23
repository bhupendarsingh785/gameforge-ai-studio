/** test_coverage_gaps.js — jo lines test nahi thi unke liye. */
const P = require('../engine/physics.js');
const C = require('../engine/core.js');
const S = require('../engine/spatial.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== physics.nearbySolids ===');
{
  const solids = [];
  for (let i = 0; i < 50; i++) solids.push(new P.Box(i * 3, 0, 2, 1));
  const sh = new S.SpatialHash(4); sh.build(solids);
  const b = new P.Body({ x: 0, y: 0, w: 1, h: 1 });
  const near = b.nearbySolids(sh);
  ok('paas ke solids mile', near && near.length > 0, near ? near.length : 'null');
  ok('sab 50 nahi', near.length < 50, near.length + ' < 50');
  ok('null hash -> null', b.nearbySolids(null) === null);
}

console.log('\n=== physics non-finite guards ===');
{
  const b = new P.Body({ x: NaN, y: 5, w: 1, h: 1 });
  b.vx = Infinity;
  b.step(1 / 120, []);
  ok('x NaN theek hua', isFinite(b.x), String(b.x));
  ok('vx Infinity theek hua', isFinite(b.vx), String(b.vx));
  ok('recovered count', b.recovered >= 1, String(b.recovered));

  const c = new P.Body({ x: 0, y: 0, w: 1, h: 1 });
  c.vx = NaN; c.vy = -Infinity;
  c.step(1 / 120, []);
  ok('step ke baad finite', isFinite(c.x) && isFinite(c.y) && isFinite(c.vx) && isFinite(c.vy));
}

console.log('\n=== physics.jumpVelocity + timeToApex ===');
{
  const v = P.jumpVelocity(1.6);
  ok('jumpVelocity(1.6) ~5.6', Math.abs(v - Math.sqrt(2 * 9.81 * 1.6)) < 1e-9, v.toFixed(2));
  ok('jumpVelocity(0) = 0', P.jumpVelocity(0) === 0);
  ok('jumpVelocity(negative) = 0', P.jumpVelocity(-5) === 0);
  const t = P.timeToApex(v);
  ok('timeToApex = v/g', Math.abs(t - v / 9.81) < 1e-9, t.toFixed(3));
  ok('timeToApex(negative) positive', P.timeToApex(-10) > 0);
}

console.log('\n=== Camera bounds ===');
{
  const cam = new C.Camera(16, 9);
  cam.setBounds(32, 12);
  ok('bounds set hua', cam.bounds && cam.bounds.w === 32, JSON.stringify(cam.bounds));

  const body = { x: 0, y: 0, w: 1, h: 1, facing: 1 };
  // player bahut left — camera clamp hona chahiye
  for (let i = 0; i < 200; i++) cam.follow(body, 1 / 60);
  ok('camera left clamp', cam.x >= 0, cam.x.toFixed(2));

  // player bahut right
  body.x = 1000;
  for (let i = 0; i < 300; i++) cam.follow(body, 1 / 60);
  const maxX = Math.max(0, 32 - 16);
  ok('camera right clamp', cam.x <= maxX + 1e-6, cam.x.toFixed(2) + ' <= ' + maxX);

  // chhota world — centre me
  const cam2 = new C.Camera(16, 9);
  cam2.setBounds(8, 5);
  const b2 = { x: 0, y: 0, w: 1, h: 1, facing: 1 };
  for (let i = 0; i < 200; i++) cam2.follow(b2, 1 / 60);
  ok('chhota world centre me', Math.abs(cam2.x - (8 - 16) / 2) < 1e-6, cam2.x.toFixed(2));
  ok('chhota world y centre', Math.abs(cam2.y - (5 - 9) / 2) < 1e-6, cam2.y.toFixed(2));
}

console.log('\n=== Camera follow smooth ===');
{
  const cam = new C.Camera(16, 9);
  const body = { x: 0, y: 0, w: 1, h: 1, facing: 1 };
  cam.follow(body, 1 / 60);
  const x1 = cam.x;
  cam.follow(body, 1 / 60);
  const x2 = cam.x;
  ok('smooth — jerk nahi', Math.abs(x2 - x1) < 5, `${x1.toFixed(2)} -> ${x2.toFixed(2)}`);
  // lead — facing ke hisaab se aage dekhta hai
  const camR = new C.Camera(16, 9);
  const bR = { x: 10, y: 0, w: 1, h: 1, facing: 1 };
  const camL = new C.Camera(16, 9);
  const bL = { x: 10, y: 0, w: 1, h: 1, facing: -1 };
  for (let i = 0; i < 300; i++) { camR.follow(bR, 1 / 60); camL.follow(bL, 1 / 60); }
  ok('facing lead', camR.x > camL.x, `${camR.x.toFixed(2)} > ${camL.x.toFixed(2)}`);
}

console.log('\n=== Loop ===');
{
  // Node me requestAnimationFrame nahi hota — stub lagao
  let rafCalls = 0;
  global.requestAnimationFrame = (fn) => { rafCalls++; return 1; };
  global.performance = global.performance || { now: () => Date.now() };

  const L = new C.Loop(() => {}, () => {});
  ok('Loop bana', !!L, typeof L.start);
  ok('shuru me running false', L.running === false);
  ok('fps 0 se shuru', L.fps === 0);
  ok('droppedTime 0', L.droppedTime === 0);
  L.start();
  const after1 = rafCalls;
  L.start();                 // double start — naya RAF chain nahi banana
  ok('double start safe', L.running === true && rafCalls === after1,
     rafCalls + ' RAF call');
  L.stop();
  ok('stop ke baad false', L.running === false);
  delete global.requestAnimationFrame;
}

console.log('\n=== Input (DOM ke bina) ===');
{
  // Node me window nahi — Input ko crash nahi karna chahiye
  const inp = new C.Input();
  ok('Input bina DOM crash nahi', inp.left === false && inp.right === false);
  ok('_keys bana', typeof inp._keys === 'object');
}

console.log('\n=== MUTATION KILLERS — exact values ===');
{
  // Box.right() — mutation `+` -> `-` ko pakadta hai
  const b = new P.Box(10, 20, 3, 4);
  ok('right() = x + w', b.right() === 13, String(b.right()));
  ok('bottom() = y + h', b.bottom && b.bottom() === 24, b.bottom ? String(b.bottom()) : 'n/a');

  // overlap boundary — `>` -> `>=` ko pakadta hai
  const a1 = new P.Box(0, 0, 2, 2);
  const touching = new P.Box(2, 0, 2, 2);   // bilkul kinare par
  ok('touching overlap NAHI', a1.overlaps(touching) === false, String(a1.overlaps(touching)));
  const inside = new P.Box(1, 1, 2, 2);
  ok('andar wala overlap HAAN', a1.overlaps(inside) === true, String(a1.overlaps(inside)));
  const corner = new P.Box(1.9, 1.9, 2, 2);
  ok('corner overlap HAAN', a1.overlaps(corner) === true, String(a1.overlaps(corner)));

  // penetration — `-` -> `+` ko pakadta hai
  const pen = a1.penetration(inside);
  ok('penetration.x sahi', Math.abs(pen.x - 1) < 1e-9, String(pen.x));
  ok('penetration.y sahi', Math.abs(pen.y - 1) < 1e-9, String(pen.y));

  // Body defaults — `||` -> `&&` ko pakadta hai
  const bd = new P.Body({});
  ok('default x = 0', bd.x === 0, String(bd.x));
  ok('default y = 0', bd.y === 0, String(bd.y));
  ok('default w = 0.6', bd.w === 0.6, String(bd.w));
  ok('default h = 1.7', bd.h === 1.7, String(bd.h));

  // solid default — `!==` -> `===` ko pakadta hai
  const bd2 = new P.Body({ x: 1 });
  ok('solid default true', bd2.solid === true, String(bd2.solid));
  const bd3 = new P.Body({ x: 1, solid: false });
  ok('solid false respect', bd3.solid === false, String(bd3.solid));
}

console.log('\n=== KALMAN MUTATION KILLERS ===');
{
  const K = require('../engine/ai/kalman.js');
  // constructor defaults — `=== undefined ? 0 : o.x` mutation ko pakadta
  const k0 = new K.Kalman1D({});
  ok('default x = 0', k0.x === 0, String(k0.x));
  ok('default p = 1', k0.p === 1, String(k0.p));
  const kx = new K.Kalman1D({ x: 5, p: 2 });
  ok('x respect', kx.x === 5, String(kx.x));
  ok('p respect', kx.p === 2, String(kx.p));
  // x=0 explicitly diya to 0 hi rahe (undefined check)
  const kz = new K.Kalman1D({ x: 0 });
  ok('x=0 respect', kz.x === 0, String(kz.x));

  // q guard — `q < 0` mutation ko pakadta
  const kq = new K.Kalman1D({ q: -5 });
  kq.update(1);
  ok('negative q -> 0', kq.q === 0, String(kq.q));
  const kq2 = new K.Kalman1D({ q: 0 });
  kq2.update(1);
  ok('q=0 valid', kq2.q === 0, String(kq2.q));

  // r guard — `r <= 0` mutation ko pakadta
  const kr = new K.Kalman1D({ r: 0 });
  kr.update(1);
  ok('r=0 -> 1', kr.r === 1, String(kr.r));
  const kr2 = new K.Kalman1D({ r: -3 });
  kr2.update(1);
  ok('negative r -> 1', kr2.r === 1, String(kr2.r));
  const kr3 = new K.Kalman1D({ r: 4 });
  kr3.update(1);
  ok('r=4 valid', kr3.r === 4, String(kr3.r));

  // p guard
  const kp = new K.Kalman1D({ p: 0 });
  kp.update(1);
  ok('p=0 -> 1', kp.p > 0, String(kp.p));

  // update asli kaam karta hai
  const ku = new K.Kalman1D({ x: 0, p: 1, q: 0.01, r: 4 });
  ku.update(10);
  ok('update x badhaya', ku.x > 0 && ku.x < 10, ku.x.toFixed(2));
  ok('update p ghata', ku.p < 1, ku.p.toFixed(3));

  // predict
  if (ku.predict) {
    const before = ku.x;
    ku.predict(1.0, 0.1);
    ok('predict aage badhaya', ku.x !== before, ku.x.toFixed(2));
  }
}

console.log('\n=== PLANNER MUTATION KILLERS ===');
{
  const PL = require('../engine/ai/planner.js');
  // Action.risk default — `=== undefined ? 0` mutation ko pakadta
  const a0 = new PL.Action('x', { p: 1 }, { q: 1 });
  ok('risk default 0', a0.risk === 0, String(a0.risk));
  const a1 = new PL.Action('x', { p: 1 }, { q: 1 }, { risk: 0.5 });
  ok('risk respect', a1.risk === 0.5, String(a1.risk));

  // value floor 0.05 — `< 0.05` mutation ko pakadta
  const a2 = new PL.Action('y', { p: 1 }, { q: 1 });
  a2.value = 0.001;
  a2.learn(false, 0, 1);            // bahut fail
  ok('value floor 0.05', a2.value >= 0.05, a2.value.toFixed(3));

  // maxDepth — `>= maxDepth` mutation ko pakadta
  const acts = [
    new PL.Action('s1', { a: 1 }, { b: 1 }, { cost: 1 }),
    new PL.Action('s2', { b: 1 }, { c: 1 }, { cost: 1 }),
    new PL.Action('s3', { c: 1 }, { d: 1 }, { cost: 1 }),
    new PL.Action('s4', { d: 1 }, { e: 1 }, { cost: 1 })
  ];
  const pl1 = new PL.Planner(acts, { maxDepth: 2 });
  const p1 = pl1.plan(new PL.State({ a: 1, b: 0, c: 0, d: 0, e: 0 }), { e: 1 });
  ok('maxDepth 2 me 4-step nahi', p1 === null || p1.length <= 2,
     p1 ? p1.length + ' step' : 'null');
  const pl2 = new PL.Planner(acts, { maxDepth: 6 });
  const p2 = pl2.plan(new PL.State({ a: 1, b: 0, c: 0, d: 0, e: 0 }), { e: 1 });
  ok('maxDepth 6 me 4-step mila', p2 && p2.length === 4, p2 ? p2.length + ' step' : 'null');

  // maxNodes — `expanded < maxNodes` mutation ko pakadta
  const pl3 = new PL.Planner(acts, { maxNodes: 1 });
  const p3 = pl3.plan(new PL.State({ a: 1, b: 0, c: 0, d: 0, e: 0 }), { e: 1 });
  ok('maxNodes 1 me plan nahi', p3 === null, p3 ? p3.length + ' step' : 'null');

  // State.key deterministic — keys sort honi chahiye
  const s1 = new PL.State({ b: 1, a: 0 });
  const s2 = new PL.State({ a: 0, b: 1 });
  ok('state key same (order alag)', s1.key() === s2.key(), s1.key());
  const s3 = new PL.State({ a: 1, b: 0 });
  ok('state key alag (value alag)', s1.key() !== s3.key());

  // Brain planIndex — `>= plan_.length` mutation ko pakadta
  const br = new PL.Brain(acts, { alpha: 0.3 });
  br.setGoal({ e: 1 });
  const st = new PL.State({ a: 1, b: 0, c: 0, d: 0, e: 0 });
  const first = br.next(st);
  ok('brain pehla action', first && first.name === 's1', first ? first.name : 'null');
  br.report(true);
  // state update karo — action ka effect lagao, warna precondition
  // check (jo maine cache bug ke liye joda) replan kar dega
  const st2 = st.apply({ b: 1 });
  const second = br.next(st2);
  ok('report ke baad agla', second && second.name === 's2', second ? second.name : 'null');
}

console.log('\n=== MUTATE TOOL — file restore guaranteed ===');
{
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'mutate.js'), 'utf8');
  ok('exit handler hai', /process\.on\('exit'/.test(src));
  ok('SIGTERM handler hai', /SIGTERM/.test(src));
  ok('SIGINT handler hai', /SIGINT/.test(src));
  ok('_dirty map hai', /_dirty/.test(src));
  ok('restore verify karta hai', /back !== orig/.test(src));
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
