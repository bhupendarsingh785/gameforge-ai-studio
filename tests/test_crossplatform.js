/**
 * test_crossplatform.js — kya simulation doosri machine par same chalegi?
 *
 * Research (Scientropic, Gaffer On Games): float alag platform par alag ho
 * sakta hai. Yeh test naapta hai ki mera engine kitna **sensitive** hai —
 * taaki main jhooth na bolun "replay har jagah chalega".
 */
const P = require('../engine/physics.js');
const { FeelConfig, Controller } = require('../engine/feel.js');
const { SpatialHash } = require('../engine/spatial.js');
const { World } = require('../engine/ecs/ecs.js');
const { findPath } = require('../engine/ai/pathfind.js');
const D = require('../engine/determinism.js');

let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

const DT = 1 / 120;

function makeSetup(opts) {
  opts = opts || {};
  return () => {
    const b = new P.Body({ x: 2, y: 8, w: 0.55, h: 1.7 });
    const c = new Controller(b, new FeelConfig({ tickRate: 120, runSpeed: 4.2 }));
    const solids = [new P.Box(-50, 10, 100, 1), new P.Box(-1, 0, 1, 12), new P.Box(30, 0, 1, 12)];
    return { bodies: () => [b], step: (d, i) => c.step(i, solids, d) };
  };
}

function inputs(n) {
  const out = [];
  for (let i = 0; i < n; i++)
    out.push({ right: i % 120 < 60, left: i % 120 >= 60, jump: i % 50 === 0 });
  return out;
}

console.log('=== 1. entity ka order — farak nahi hona chahiye ===');
{
  // Agar sim entity ke insertion order par depend karti, to alag machine
  // (jahan Map ka order alag ho) par replay toot jaata.
  const order1 = [1, 2, 3, 4], order2 = [4, 2, 1, 3];
  function trace(order) {
    const bs = order.map(i => { const b = new P.Body({ x: i, y: 8, w: 0.5, h: 1.7 }); b.id = i; return b; });
    const ctls = bs.map(b => new Controller(b, new FeelConfig({ tickRate: 120 })));
    const solids = [new P.Box(-50, 10, 100, 1)];
    const out = [];
    for (let t = 0; t < 240; t++) {
      bs.forEach((b, i) => ctls[i].step({ right: true, jump: t % 40 === 0 }, solids, DT));
      out.push(D.hashState({ bodies: bs.slice().sort((a, b) => a.id - b.id) }));
    }
    return out;
  }
  const a = trace(order1), b = trace(order2);
  ok('order badalne se hash same', a.every((h, i) => h === b[i]));
}

console.log('\n=== 2. spatial hash — order se farak nahi ===');
{
  const items = [
    { x: 0, y: 0, w: 1, h: 1, __id: 1 }, { x: 0.5, y: 0.5, w: 1, h: 1, __id: 2 },
    { x: 2, y: 2, w: 1, h: 1, __id: 3 }, { x: 1.5, y: 0.5, w: 1, h: 1, __id: 4 }
  ];
  const a = new SpatialHash(2).build(items);
  const b = new SpatialHash(2).build(items.slice().reverse());
  const q = { x: 0, y: 0, w: 3, h: 3 };
  const na = a.near(q).map(i => i.__id).sort().join(',');
  const nb = b.near(q).map(i => i.__id).sort().join(',');
  ok('build order se near() same', na === nb, na);
}

console.log('\n=== 3. ECS — id allocation deterministic ===');
{
  function run() {
    const w = new World();
    const ids = [];
    for (let i = 0; i < 10; i++) { const e = w.create(); w.add(e, 'pos', { x: i }); ids.push(e); }
    return ids.join(',');
  }
  ok('id hamesha same', run() === run(), run().slice(0, 20));
}

console.log('\n=== 4. A* — tie-breaking deterministic ===');
{
  // Do barabar raaste hon to A* hamesha ek hi chune
  const grid = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0]
  ];
  const a = JSON.stringify(findPath(grid, { x: 0, y: 0 }, { x: 2, y: 2 }));
  const b = JSON.stringify(findPath(grid, { x: 0, y: 0 }, { x: 2, y: 2 }));
  ok('same path har baar', a === b, a.slice(0, 40));
}

console.log('\n=== 5. float32 vs float64 — kitna sensitive? ===');
{
  // Yeh HONEST naap hai. Agar float32/float64 me farak aata hai to
  // matlab replay doosri machine par alag chalega — chhupana nahi.
  const r = D.precisionDrift(makeSetup(), inputs(60), DT);
  ok('precision drift DETECT ho raha hai', r.drift === true,
     'firstDiff tick ' + r.firstDiff + ' — float32 aur float64 alag');
  console.log('     → matlab: replay ke liye SAME precision chahiye.');
  console.log('     → cross-machine replay ke liye fixed-point chahiye hoga.');
}

console.log('\n=== 6. seed se RNG deterministic ===');
{
  const { rng } = require('../engine/proptest.js');
  const a = [], b = [];
  const r1 = rng(42), r2 = rng(42);
  for (let i = 0; i < 100; i++) { a.push(r1()); b.push(r2()); }
  ok('same seed = same sequence', a.every((v, i) => v === b[i]));
  const r3 = rng(43), c = [];
  for (let i = 0; i < 100; i++) c.push(r3());
  ok('alag seed = alag sequence', !a.every((v, i) => v === c[i]));
}

console.log('\n=== 7. NaN se poison nahi hota ===');
{
  // ek body NaN ho jaye to doosri bodies farak na hon
  const b1 = new P.Body({ x: 0, y: 8, w: 0.5, h: 1.7 });
  const b2 = new P.Body({ x: 5, y: 8, w: 0.5, h: 1.7 });
  const c1 = new Controller(b1, new FeelConfig({}));
  const c2 = new Controller(b2, new FeelConfig({}));
  const solids = [new P.Box(-50, 10, 100, 1)];
  for (let t = 0; t < 60; t++) {
    c1.step({ right: true }, solids, DT);
    c2.step({ right: true }, solids, DT);
  }
  const before = b2.x;
  b1.x = NaN;                       // ek body ko jaan-boojh kar toda
  for (let t = 0; t < 10; t++) {
    c1.step({ right: true }, solids, DT);
    c2.step({ right: true }, solids, DT);
  }
  ok('NaN doosri body tak nahi pahuncha', isFinite(b2.x) && b2.x > before,
     'b2.x=' + b2.x.toFixed(2));
  ok('NaN wali body recover hui', isFinite(b1.x), 'recovered=' + (b1.recovered || 0));
}

console.log('\n' + '='.repeat(50));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
