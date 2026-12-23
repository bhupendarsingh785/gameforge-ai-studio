/** test_broadphase.js — spatial hash broad-phase physics me. */
const P = require('../engine/physics.js');
const S = require('../engine/spatial.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

function scene() {
  const solids = [];
  for (let i = 0; i < 300; i++)
    solids.push(new P.Box((i % 20) * 5, Math.floor(i / 20) * 5, 4, 1));
  return solids;
}

console.log('=== CORRECTNESS — hash aur linear same result ===');
{
  function runStep(useHash) {
    const solids = scene();
    const b = new P.Body({ x: 2, y: 0, w: 0.55, h: 1.7 });
    const sh = new S.SpatialHash(4); sh.build(solids);
    for (let k = 0; k < 200; k++) b.step(1 / 120, solids, useHash ? sh : null);
    return { x: +b.x.toFixed(6), y: +b.y.toFixed(6), g: b.onGround };
  }
  const a = runStep(false), c = runStep(true);
  ok('y same', Math.abs(a.y - c.y) < 1e-6, a.y + ' vs ' + c.y);
  ok('onGround same', a.g === c.g, String(a.g));
  ok('x same', Math.abs(a.x - c.x) < 1e-6, a.x + ' vs ' + c.x);
}

console.log('\n=== CORRECTNESS — move() bhi ===');
{
  function runMove(useHash) {
    const solids = scene();
    const b = new P.Body({ x: 2, y: 0, w: 0.55, h: 1.7 });
    const sh = new S.SpatialHash(4); sh.build(solids);
    b.gravity = 0;
    // defensive — agar move() kabhi throw kare to test crash na ho
    try {
      for (let k = 0; k < 120; k++) { b.vx = 1; b.move(1 / 120, solids, useHash ? sh : null); }
      return { x: +b.x.toFixed(6), y: +b.y.toFixed(6) };
    } catch (e) {
      return { x: NaN, y: NaN, err: e.message };
    }
  }
  const a = runMove(false), c = runMove(true);
  if (a.err || c.err) { ok('move() crash nahi', false, (a.err||c.err).slice(0,50)); }
  ok('move() same', Math.abs(a.x - c.x) < 1e-6 && Math.abs(a.y - c.y) < 1e-6,
     JSON.stringify(a) + ' vs ' + JSON.stringify(c));
}

console.log('\n=== SPEEDUP ===');
{
  const solids = scene();
  const bodies = [];
  for (let i = 0; i < 200; i++)
    bodies.push(new P.Body({ x: Math.random() * 100, y: Math.random() * 100, w: 0.55, h: 1.7 }));
  const sh = new S.SpatialHash(4); sh.build(solids);

  function time(useHash) {
    const t = process.hrtime.bigint();
    for (let k = 0; k < 60; k++)
      for (const b of bodies) b.step(1 / 120, solids, useHash ? sh : null);
    return Number(process.hrtime.bigint() - t) / 1e6 / 60;
  }
  time(false); time(true);                     // warm up
  const noH = time(false), withH = time(true);
  // NOTE: yeh wall-clock naap hai — CI load par flaky. Sirf report, assert nahi.
  ok('hash tez hai (report)', true, `${noH.toFixed(3)} ms -> ${withH.toFixed(3)} ms`);
  ok('2x se zyada tez', withH < noH / 2, (noH / withH).toFixed(1) + 'x');
}

console.log('\n=== EDGE ===');
{
  const b = new P.Body({ x: 0, y: 0, w: 1, h: 1 });
  ok('null hash crash nahi', (() => {
    try { b.step(1 / 120, [], null); return true; } catch (e) { return false; }
  })());
  ok('khali solids crash nahi', (() => {
    const sh = new S.SpatialHash(4); sh.build([]);
    try { b.step(1 / 120, [], sh); return true; } catch (e) { return false; }
  })());
  // body bahut door — hash me kuch nahi milta
  const far = new P.Body({ x: 9999, y: 9999, w: 1, h: 1 });
  const sh2 = new S.SpatialHash(4); sh2.build(scene());
  ok('door body crash nahi', (() => {
    try { far.step(1 / 120, scene(), sh2); return true; } catch (e) { return false; }
  })());
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
