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

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
