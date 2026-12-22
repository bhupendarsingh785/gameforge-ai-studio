/**
 * test_advanced.js — ECS, spatial, A*, brain, replay.
 * node tests/test_advanced.js
 */
const { World } = require('../engine/ecs/ecs.js');
const { SpatialHash } = require('../engine/spatial.js');
const { findPath } = require('../engine/ai/pathfind.js');
const { enemyBrain } = require('../engine/ai/brain.js');
const { Recorder, Player, stats } = require('../engine/replay.js');

let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

// ── ECS ──────────────────────────────────────────────────────────
console.log('=== ECS ===');
{
  const w = new World();
  const a = w.create(), b = w.create(), c = w.create();
  ok('3 entity bane', w.entities.size === 3, w.entities.size);
  w.add(a, 'pos', { x: 1 }); w.add(a, 'vel', { v: 2 });
  w.add(b, 'pos', { x: 5 });
  w.add(c, 'pos', { x: 9 }); w.add(c, 'vel', { v: 1 });
  ok('query pos+vel = 2', w.query(['pos', 'vel']).length === 2);
  ok('query pos = 3', w.query(['pos']).length === 3);
  ok('get kaam karta', w.get(a, 'pos').x === 1);
  ok('has kaam karta', w.has(a, 'vel') && !w.has(b, 'vel'));
  w.destroy(b);
  ok('destroy ke baad pos = 2', w.query(['pos']).length === 2,
     w.query(['pos']).length + ' (cache bug tha)');
  w.remove(a, 'vel');
  ok('remove ke baad pos+vel = 1', w.query(['pos', 'vel']).length === 1);

  // system
  let ran = 0;
  const w2 = new World();
  w2.system(() => ran++);
  w2.update(0.016); w2.update(0.016);
  ok('system 2 baar chala', ran === 2, ran);

  // perf — 10,000 entity query
  const w3 = new World();
  for (let i = 0; i < 10000; i++) { const e = w3.create(); w3.add(e, 'pos', { x: i }); }
  const t0 = Date.now();
  const q = w3.query(['pos']);
  const ms = Date.now() - t0;
  ok('10k query < 200ms', ms < 200, ms + 'ms, ' + q.length + ' entity');
}

// ── Spatial hash ─────────────────────────────────────────────────
console.log('\n=== spatial hash ===');
{
  const sh = new SpatialHash(1);
  sh.build([
    { x: 0, y: 0, w: 1, h: 1, __id: 1 },
    { x: 0.5, y: 0.5, w: 1, h: 1, __id: 2 },
    { x: 10, y: 10, w: 1, h: 1, __id: 3 }
  ]);
  ok('near de-duplicated', sh.near({ x: 0, y: 0, w: 1, h: 1 }).length === 2,
     sh.near({ x: 0, y: 0, w: 1, h: 1 }).length + ' (dup bug tha)');
  ok('door wala nahi mila',
     !sh.near({ x: 0, y: 0, w: 1, h: 1 }).some(i => i.__id === 3));
  let pairs = 0;
  sh.eachPair(() => pairs++);
  ok('pair 1 (paas wale 2)', pairs === 1, pairs);

  // perf — 1000 box
  const items = [];
  for (let i = 0; i < 1000; i++)
    items.push({ x: Math.random() * 100, y: Math.random() * 100, w: 1, h: 1, __id: i });
  const sh2 = new SpatialHash(4);
  const t0 = Date.now();
  sh2.build(items);
  const near = sh2.near({ x: 50, y: 50, w: 2, h: 2 });
  const ms = Date.now() - t0;
  ok('1000 box < 100ms', ms < 100, ms + 'ms, ' + near.length + ' paas me');
}

// ── A* ───────────────────────────────────────────────────────────
console.log('\n=== A* pathfinding ===');
{
  const grid = [
    [0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 0, 0, 0]
  ];
  const p = findPath(grid, { x: 0, y: 0 }, { x: 0, y: 4 });
  ok('raasta mila', p !== null);
  ok('start path me nahi', p && !p.some(n => n.x === 0 && n.y === 0),
     '(reconstruction bug tha)');
  ok('goal path me hai', p && p.some(n => n.x === 0 && n.y === 4));
  ok('4 step', p && p.length === 4, p && p.length);
  ok('deewar se nahi guzra', p && !p.some(n => grid[n.y][n.x] === 1));

  ok('band level null', findPath([[0, 1], [1, 0]], { x: 0, y: 0 }, { x: 1, y: 1 }) === null);
  ok('same jagah khaali', findPath([[0]], { x: 0, y: 0 }, { x: 0, y: 0 }).length === 0);
  ok('deewar par start null', findPath([[1]], { x: 0, y: 0 }, { x: 0, y: 0 }) === null);

  // 50x50 khula — speed
  const big = Array.from({ length: 50 }, () => new Array(50).fill(0));
  const t0 = Date.now();
  const bp = findPath(big, { x: 0, y: 0 }, { x: 49, y: 49 });
  const ms = Date.now() - t0;
  ok('50x50 path < 100ms', ms < 100 && bp, ms + 'ms, ' + (bp && bp.length) + ' step');

  // diagonal
  const d = findPath(big, { x: 0, y: 0 }, { x: 5, y: 5 }, { diagonal: true });
  ok('diagonal 5 step', d && d.length === 5, d && d.length);
}

// ── Brain FSM ────────────────────────────────────────────────────
console.log('\n=== brain FSM ===');
{
  const b = enemyBrain({ sight: 6, reach: 1.2 });
  ok('idle se shuru', b.state === 'idle', b.state);
  b.blackboard.distToPlayer = 3; b.update(0.016);   // sight 6 — dikhta hai
  ok('dekha -> chase', b.state === 'chase', b.state);
  b.blackboard.distToPlayer = 0.8; b.update(0.016); // reach 1.2 — paas
  ok('paas -> attack', b.state === 'attack', b.state);

  let attacked = 0;
  const b2 = enemyBrain({ reach: 1.2 });
  b2.blackboard.onAttack = () => attacked++;
  b2.change('attack');
  for (let i = 0; i < 60; i++) b2.update(0.016);
  ok('attack ek baar chala', attacked === 1, attacked);

  const b3 = enemyBrain({ sight: 6 });
  b3.blackboard.distToPlayer = 3;    // paas — dikhta hai
  b3.update(0.016);
  ok('paas -> chase', b3.state === 'chase', b3.state);
  b3.blackboard.distToPlayer = 20;   // bahut door — nahi dikhta
  for (let i = 0; i < 200; i++) b3.update(0.016);
  ok('kho gaya -> patrol', b3.state === 'patrol', b3.state);
  // flag par bharosa nahi — sirf distance
  const b5 = enemyBrain({ sight: 6 });
  b5.blackboard.seePlayer = true;    // jhooth
  b5.blackboard.distToPlayer = 50;   // asli baat
  b5.update(0.016);
  ok('jhootha seePlayer ignore', b5.state !== 'chase', b5.state);

  const b4 = enemyBrain({});
  b4.change('dead');
  ok('dead me vx 0', b4.blackboard.dead === true);
}

// ── Replay ───────────────────────────────────────────────────────
console.log('\n=== replay ===');
{
  const r = new Recorder();
  for (let i = 0; i < 100; i++) r.record({ left: i < 50, right: false, jump: i % 20 === 0 });
  const rec = r.finish();
  const st = stats(rec);
  ok('100 frame record', st.rawFrames === 100, st.rawFrames);
  ok('RLE compress hua', st.runs < 20, st.runs + ' runs');
  ok('ratio < 0.3', st.ratio < 0.3, st.ratio.toFixed(2));

  const p = new Player(rec);
  let n = 0, lefts = 0;
  while (!p.done()) { const f = p.next(); if (f.left) lefts++; n++; }
  ok('100 frame replay', n === 100, n);
  ok('50 left frame', lefts === 50, lefts);
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
