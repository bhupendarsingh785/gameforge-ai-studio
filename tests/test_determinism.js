/** test_determinism.js — simulation sach me deterministic hai? */
const D = require('../engine/determinism.js');
const P = require('../engine/physics.js');
const { FeelConfig, Controller } = require('../engine/feel.js');
const { PlatformNav } = require('../engine/ai/platform_nav.js');
const { enemyBrain } = require('../engine/ai/brain.js');
const { PathFollower } = require('../engine/ai/steer.js');
const { Animator, playerClips, clipFor } = require('../engine/anim.js');
const { Recorder, Player: ReplayPlayer } = require('../engine/replay.js');
const { SpatialHash } = require('../engine/spatial.js');
const { World } = require('../engine/ecs/ecs.js');

let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

const DT = 1 / 120;
const N = 1800;   // 15 second

/** Poore game ka ek run — sab systems saath */
function makeWorld() {
  const grid = [];
  for (let y = 0; y < 12; y++) grid.push(new Array(32).fill(0));
  for (let x = 0; x < 32; x++) grid[10][x] = 1;
  for (let x = 14; x < 18; x++) grid[10][x] = 0;    // 4-cell khaai

  const solids = [];
  for (let y = 0; y < 12; y++) for (let x = 0; x < 32; x++)
    if (grid[y][x]) solids.push(new P.Box(x, y, 1, 1));
  solids.push(new P.Box(-1, 0, 1, 12));
  solids.push(new P.Box(32, 0, 1, 12));

  const player = new P.Body({ x: 2, y: 8, w: 0.55, h: 1.7 });
  player.id = 1;
  const ctl = new Controller(player, new FeelConfig({
    tickRate: 120, jumpHeight: 1.6, timeToApex: 0.32, runSpeed: 4.2
  }), { bounds: { minX: 0, maxX: 32, maxY: 30 } });

  const enemies = [];
  for (let i = 0; i < 3; i++) {
    const e = new P.Body({ x: 6 + i * 4, y: 8.3, w: 0.7, h: 0.7 });
    e.id = 10 + i;
    e.brain = enemyBrain({ sight: 7, reach: 1.1, speed: 1.8 });
    e.steer = new PathFollower({ radius: 0.55, maxSpeed: 1.8 });
    e.repath = 0;
    enemies.push(e);
  }

  const nav = new PlatformNav(grid, { jumpV: 10, walkV: 4.2 });
  const anim = new Animator(playerClips(), 'idle');
  const spatial = new SpatialHash(2);
  const ecs = new World();
  for (let i = 0; i < 20; i++) {
    const e = ecs.create();
    ecs.add(e, 'pos', { x: i, y: 0 });
    ecs.add(e, 'vel', { v: 1 });
  }

  let tick = 0, score = 0;

  return {
    state() {
      const bodies = [player].concat(enemies);
      return {
        bodies: bodies,
        extra: {
          tick: tick, score: score,
          anim: anim.current, animFrame: anim.frame(),
          enemyStates: enemies.map(e => e.brain.state).join(','),
          ecsCount: ecs.entities.size
        }
      };
    },
    step(dt, input) {
      tick++;
      ctl.step(input, solids, dt);
      anim.play(clipFor({ vx: player.vx, onGround: player.onGround }));
      anim.update(dt);

      for (const e of enemies) {
        const bb = e.brain.blackboard;
        bb.x = e.x; bb.playerX = player.x;
        bb.distToPlayer = Math.abs((e.x + e.w / 2) - (player.x + player.w / 2));
        e.brain.update(dt);
        if (e.brain.state === 'chase') {
          e.repath -= dt;
          if (e.repath <= 0 || e.steer.done) {
            const path = nav.findPath(Math.floor(e.x), Math.floor(e.y),
                                      Math.floor(player.x), Math.floor(player.y),
                                      { maxNodes: 2000 });
            if (path && path.length) e.steer.setPath(path);
            e.repath = 0.35;
          }
          const mv = e.steer.step({ x: e.x, y: e.y }, { x: e.vx, y: 0 }, dt, 1);
          e.vx = mv.vx; bb.vx = mv.vx;
        } else {
          e.vx = bb.vx || 0;
        }
        e.step(dt, solids);
      }

      // spatial + ecs bhi chalao — woh bhi deterministic hone chahiye
      spatial.build([player].concat(enemies));
      ecs.update(dt);

      if (Math.abs(player.x - 20) < 1) score += 1;
    }
  };
}

/** Deterministic input — Math.random nahi */
function inputs(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      left: (i % 240) < 90,
      right: (i % 240) >= 90 && (i % 240) < 200,
      jump: (i % 150) < 25
    });
  }
  return out;
}

console.log('=== hash ===');
{
  ok('same state = same hash',
     D.hashState({ bodies: [{ x: 1, y: 2 }] }) === D.hashState({ bodies: [{ x: 1, y: 2 }] }));
  ok('1e-9 farak pakda',
     D.hashState({ bodies: [{ x: 1 }] }) !== D.hashState({ bodies: [{ x: 1 + 1e-9 }] }));
  ok('NaN alag se', D.floatBits(NaN) === 'NaN');
  ok('extra keys sorted (order se farak nahi)',
     D.hashState({ extra: { a: 1, b: 2 } }) === D.hashState({ extra: { b: 2, a: 1 } }));
}

console.log('\n=== poora game deterministic? ===');
{
  const r = D.verify(makeWorld, inputs(N), DT);
  ok('2 run, har tick same', r.ok, r.msg);
  ok('1801 digest', r.ticks === N + 1, r.ticks);
}

console.log('\n=== 3 run — teesra bhi same ===');
{
  const a = D.traceRun(makeWorld, inputs(N), DT);
  const b = D.traceRun(makeWorld, inputs(N), DT);
  const c = D.traceRun(makeWorld, inputs(N), DT);
  let same = true;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] || a[i] !== c[i]) { same = false; break; }
  ok('teeno run same', same);
}

console.log('\n=== replay kaam karta hai? ===');
{
  const inp = inputs(N);
  const expected = D.traceRun(makeWorld, inp, DT);
  const m = D.replayMatches(makeWorld, inp, DT, expected);
  ok('replay exact match', m.ok, 'firstDiff=' + m.firstDiff);

  // ek input badla -> farak dikhna chahiye
  const bad = inp.slice();
  bad[500] = { left: !bad[500].left, right: bad[500].right, jump: bad[500].jump };
  const m2 = D.replayMatches(makeWorld, bad, DT, expected);
  ok('galat input pakda', !m2.ok, 'firstDiff=' + m2.firstDiff);
  ok('farak 500 ke baad', m2.firstDiff >= 500, m2.firstDiff);
}

console.log('\n=== recorder -> player round-trip ===');
{
  const inp = inputs(600);
  const rec = new Recorder();
  for (const i of inp) rec.record(i);
  const data = rec.finish();
  const rp = new ReplayPlayer(data);
  const back = [];
  while (!rp.done()) back.push(rp.next());
  let match = back.length === inp.length;
  if (match) for (let i = 0; i < inp.length; i++) {
    if (!!inp[i].left !== !!back[i].left || !!inp[i].jump !== !!back[i].jump) { match = false; break; }
  }
  ok('record -> replay same input', match, back.length + ' frame');
}

console.log('\n' + '='.repeat(44));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
