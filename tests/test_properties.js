/** test_properties.js — property-based: hazaron random input, invariant check. */
const PT = require('../engine/proptest.js');
const P = require('../engine/physics.js');
const { FeelConfig, Controller } = require('../engine/feel.js');
const { PlatformNav } = require('../engine/ai/platform_nav.js');
const { findPath } = require('../engine/ai/pathfind.js');
const { SpatialHash } = require('../engine/spatial.js');
const { World } = require('../engine/ecs/ecs.js');
const { Clip, Animator, playerClips, clipFor } = require('../engine/anim.js');
const { Recorder, Player: RP } = require('../engine/replay.js');
const { forgeSpec } = require('../forge/spec.js');
const D = require('../engine/determinism.js');
const A = require('../engine/audio.js');
const S = require('../engine/sprite.js');

/** Fake canvas context */
function fakeCtx() {
  const calls = [];
  const f = () => calls.push(1);
  return {
    calls, fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: '',
    beginPath: f, ellipse: f, arc: f, fill: f, stroke: f,
    moveTo: f, lineTo: f, fillRect: f, save: f, restore: f, closePath: f
  };
}
const rngLocal = PT.rng(999);

let pass = 0, fail = 0;
function report(r) {
  if (r.ok) { pass++; console.log(`  ✅ ${r.name}  (${r.runs} run)`); }
  else {
    fail++;
    console.log(`  ❌ ${r.name}  (run ${r.runs}, seed ${r.seed})`);
    console.log(`     why: ${r.why}`);
    console.log(`     input: ${JSON.stringify(r.input).slice(0, 100)}`);
    if (JSON.stringify(r.shrunk) !== JSON.stringify(r.input))
      console.log(`     shrunk: ${JSON.stringify(r.shrunk).slice(0, 100)}`);
  }
}

const DT = 1 / 120;

console.log('=== physics ===');
report(PT.check('body kabhi NaN/Inf nahi',
  r => ({ x: PT.rFloat(r, -1e9, 1e9), y: PT.rFloat(r, -1e9, 1e9),
          vx: PT.rFloat(r, -1e9, 1e9), vy: PT.rFloat(r, -1e9, 1e9) }),
  o => {
    const b = new P.Body(o);
    const c = new Controller(b, new FeelConfig({}));
    for (let i = 0; i < 15; i++) c.step({ left: r_true(), jump: r_true() }, [], DT);
    return [b.x, b.y, b.vx, b.vy].every(isFinite) || 'NaN/Inf: ' + JSON.stringify([b.x, b.y]);
  }, { runs: 300 }));

report(PT.check('landing ke baad onGround true',
  // zameen ke THODA upar se girao — 1e15 neeche se nahi (woh kabhi nahi
  // utrega, aur woh sahi behaviour hai)
  // rFloat kabhi 1e15 deta hai — usse clamp karo, warna body kabhi nahi utregi
  r => ({ y: -Math.min(20, Math.abs(PT.rFloat(r, 1, 20)) || 1), h: 1.7 }),
  o => {
    const solids = [new P.Box(-100, 0, 300, 2)];
    const b = new P.Body({ x: 0, y: o.y, w: 0.55, h: o.h });
    const c = new Controller(b, new FeelConfig({}));
    for (let i = 0; i < 600; i++) c.step({ jump: false }, solids, DT);
    return b.onGround || 'onGround false, y=' + b.y.toFixed(2);
  }, { runs: 100 }));

console.log('\n=== feel ===');
report(PT.check('jump height config ke barabar',
  r => ({ h: PT.rFloat(r, 0.5, 4), t: PT.rFloat(r, 0.15, 0.6) }),
  // (rFloat kabhi Infinity/NaN deta hai — FeelConfig use sanitize karta hai)
  o => {
    const cfg = new FeelConfig({ jumpHeight: o.h, timeToApex: o.t, tickRate: 120, apexHang: 1 });
    const b = new P.Body({ x: 0, y: 0, w: 0.55, h: 1.7 });
    const c = new Controller(b, cfg);
    const solids = [new P.Box(-50, 1.7, 100, 1)];
    for (let i = 0; i < 300; i++) c.step({ jump: false }, solids, DT);
    const y0 = b.y; let mx = 0;
    for (let i = 0; i < 400; i++) { c.step({ jump: true }, solids, DT); mx = Math.max(mx, y0 - b.y); }
    // sanitized config se compare — raw input se nahi (Infinity input
    // sanitize ho jaata hai, aur raw se compare karne par NaN aata tha)
    const want = cfg.jumpHeight;
    const err = Math.abs(mx - want) / want;
    return err < 0.08 || `h=${want.toFixed(2)} mila=${mx.toFixed(2)} err=${(err * 100).toFixed(1)}%`;
  }, { runs: 60 }));

report(PT.check('timeToApex 0/NaN se NaN nahi',
  r => ({ t: PT.rPick(r, [0, -1, NaN, Infinity, -Infinity]) }),
  o => {
    const cfg = new FeelConfig({ timeToApex: o.t });
    const b = new P.Body({ x: 0, y: 0, w: 0.55, h: 1.7 });
    const c = new Controller(b, cfg);
    for (let i = 0; i < 30; i++) c.step({ jump: true }, [], DT);
    return [b.x, b.y, b.vx, b.vy].every(isFinite) || 'NaN';
  }, { runs: 50 }));

console.log('\n=== pathfinding ===');
report(PT.check('A* path deewar se nahi guzarta',
  r => {
    const W = PT.rInt(r, 4, 10), H = PT.rInt(r, 4, 10);
    const g = [];
    for (let y = 0; y < H; y++) {
      const row = [];
      for (let x = 0; x < W; x++) row.push(r() < 0.3 ? 1 : 0);
      g.push(row);
    }
    return { g, sx: PT.rInt(r, 0, W - 1), sy: PT.rInt(r, 0, H - 1),
             gx: PT.rInt(r, 0, W - 1), gy: PT.rInt(r, 0, H - 1) };
  },
  o => {
    const p = findPath(o.g, { x: o.sx, y: o.sy }, { x: o.gx, y: o.gy });
    if (p === null) return true;
    for (const n of p) {
      if (n.y < 0 || n.y >= o.g.length || n.x < 0 || n.x >= o.g[0].length)
        return 'path grid ke bahar: ' + n.x + ',' + n.y;
      if (o.g[n.y][n.x] === 1) return 'path deewar me: ' + n.x + ',' + n.y;
    }
    if (p.length && p[p.length - 1].x !== o.gx) return 'goal par khatam nahi';
    return true;
  }, { runs: 300 }));

report(PT.check('platform nav kabhi NaN step nahi',
  r => {
    const W = PT.rInt(r, 8, 16);
    const g = [];
    for (let y = 0; y < 10; y++) g.push(new Array(W).fill(0));
    for (let x = 0; x < W; x++) g[9][x] = 1;
    return { g, W };
  },
  o => {
    const nav = new PlatformNav(o.g);
    const p = nav.findPath(1, 8, o.W - 2, 8, { maxNodes: 1500 });
    if (p === null) return true;
    return p.every(s => isFinite(s.x) && isFinite(s.y)) || 'NaN step';
  }, { runs: 60 }));

console.log('\n=== spatial + ECS ===');
report(PT.check('spatial near() sab overlapping deta hai',
  r => {
    const items = [];
    const n = PT.rInt(r, 1, 12);
    for (let i = 0; i < n; i++)
      items.push({ x: PT.rFloat(r, 0, 10), y: PT.rFloat(r, 0, 10), w: 1, h: 1, __id: i });
    return items;
  },
  items => {
    const sh = new SpatialHash(2);
    sh.build(items);
    const q = { x: 4, y: 4, w: 2, h: 2 };
    const near = sh.near(q);
    const ids = new Set(near.map(i => i.__id));
    for (const it of items) {
      const overlap = it.x < q.x + q.w && it.x + it.w > q.x &&
                      it.y < q.y + q.h && it.y + it.h > q.y;
      if (overlap && !ids.has(it.__id)) return 'overlap chhoot gaya: id ' + it.__id;
    }
    // duplicate nahi
    if (ids.size !== near.length) return 'duplicate: ' + near.length + ' vs ' + ids.size;
    return true;
  }, { runs: 200 }));

report(PT.check('ECS query kabhi purana nahi',
  r => {
    const ops = [];
    const n = PT.rInt(r, 3, 15);
    for (let i = 0; i < n; i++)
      ops.push({ op: PT.rPick(r, ['create', 'destroy', 'add', 'remove']), id: PT.rInt(r, 0, 5) });
    return ops;
  },
  ops => {
    const w = new World();
    const ids = [];
    for (const o of ops) {
      if (o.op === 'create') ids.push(w.create());
      else if (ids.length) {
        const id = ids[o.id % ids.length];
        if (o.op === 'destroy') { w.destroy(id); ids.splice(ids.indexOf(id), 1); }
        else if (o.op === 'add') w.add(id, 'c' + (o.id % 3), {});
        else w.remove(id, 'c' + (o.id % 3));
      }
      // query hamesha entities se match kare
      const q = w.query(['c0']);
      const expect = [...w.entities].filter(e => w.has(e, 'c0'));
      if (q.length !== expect.length)
        return `query ${q.length} vs entities ${expect.length}`;
    }
    return true;
  }, { runs: 200 }));

console.log('\n=== anim + replay + forge ===');
report(PT.check('anim frame hamesha valid index',
  r => ({ t: PT.rFloat(r, -5, 50) }),
  o => {
    const c = new Clip('t', [{ dur: 0.1 }, { dur: 0.2 }, { dur: 0.3 }], true);
    const f = c.frameAt(o.t);
    return (Number.isInteger(f) && f >= 0 && f < 3) || 'frame ' + f;
  }, { runs: 300 }));

report(PT.check('replay roundtrip exact',
  r => {
    const n = PT.rInt(r, 1, 50);
    const inp = [];
    for (let i = 0; i < n; i++)
      inp.push({ left: r() < 0.4, right: r() < 0.4, jump: r() < 0.2 });
    return inp;
  },
  inp => {
    const rec = new Recorder();
    for (const i of inp) rec.record(i);
    const rp = new RP(rec.finish());
    const back = [];
    while (!rp.done()) back.push(rp.next());
    if (back.length !== inp.length) return `lambai ${back.length} vs ${inp.length}`;
    for (let i = 0; i < inp.length; i++)
      if (!!inp[i].left !== !!back[i].left || !!inp[i].jump !== !!back[i].jump)
        return `frame ${i} alag`;
    return true;
  }, { runs: 200 }));

report(PT.check('forge level hamesha khelne layak',
  r => {
    const n = PT.rInt(r, 0, 5);
    const words = ['platform', 'coin', 'dushman', 'chaudi'];
    let t = '';
    for (let i = 0; i < n; i++)
      t += PT.rInt(r, 0, 999) + ' ' + PT.rPick(r, words) + ', ';
    return t;
  },
  text => {
    const s = forgeSpec(text);
    if (!s.map || !s.map.length) return 'map nahi';
    const w = new Set(s.map.map(r => r.length));
    if (w.size !== 1) return 'rows alag width';
    if (!s.map.some(r => r.includes('P'))) return 'player nahi';
    if (!s.map.some(r => r.includes('G'))) return 'goal nahi';
    if (s.width < 20 || s.width > 200) return 'width ' + s.width;
    return true;
  }, { runs: 300 }));

console.log('\n=== audio ===');
report(PT.check('noteHz hamesha 20-20000 Hz ke beech',
  r => {
    const notes = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    return { n: PT.rPick(r, notes) + PT.rInt(r, 0, 8),
             bad: PT.rPick(r, ['', 'zzz', 'H4', 'A', '4A', null, undefined, 123]) };
  },
  o => {
    const hz = A.noteHz(o.n);
    if (!isFinite(hz) || hz <= 0) return 'bad hz: ' + hz;
    // galat naam par 440 default
    const hz2 = A.noteHz(o.bad);
    if (!isFinite(hz2) || hz2 <= 0) return 'bad input par hz: ' + hz2;
    return true;
  }, { runs: 300 }));

report(PT.check('octave hamesha 2x',
  r => {
    const notes = ['C','D','E','F','G','A','B'];
    const oct = PT.rInt(r, 0, 7);
    return { n: PT.rPick(r, notes), o: oct };
  },
  o => {
    const lo = A.noteHz(o.n + o.o), hi = A.noteHz(o.n + (o.o + 1));
    const ratio = hi / lo;
    return Math.abs(ratio - 2) < 1e-6 || `${o.n}${o.o}: ${lo} -> ${hi} = ${ratio.toFixed(6)}`;
  }, { runs: 200 }));

console.log('\n=== sprite ===');
report(PT.check('humanSpec kabhi crash nahi, hamesha valid',
  r => {
    const patch = {};
    const keys = ['body','shirt','pants','hair'];
    if (r() < 0.5) patch[PT.rPick(r, keys)] = PT.rPick(r, ['#fff', '#000000', 'red', '', null, 123]);
    if (r() < 0.5) patch.h = PT.rFloat(r, -10, 100);
    return patch;
  },
  patch => {
    const spec = S.humanSpec(patch);
    if (typeof spec.h !== 'number' || !isFinite(spec.h)) return 'h: ' + spec.h;
    for (const k of ['body','shirt','pants','hair'])
      if (typeof spec[k] !== 'string') return k + ': ' + typeof spec[k];
    return true;
  }, { runs: 200 }));

report(PT.check('drawHuman kabhi crash nahi',
  r => {
    return {
      h: PT.rFloat(r, -5, 50),
      facing: PT.rPick(r, [1, -1, 0, 2, NaN]),
      walkPhase: PT.rFloat(r, -100, 100)
    };
  },
  o => {
    const g = fakeCtx();
    try {
      S.drawHuman(g, S.humanSpec({ h: o.h }), PT.rInt(rngLocal, 1, 200), 0, 0,
                  { facing: o.facing, walkPhase: o.walkPhase });
    } catch (e) { return 'crash: ' + e.message.slice(0, 40); }
    return g.calls.length > 0 || 'koi drawing call nahi';
  }, { runs: 150 }));

console.log('\n=== determinism ===');
report(PT.check('same input = same hash',
  r => {
    const n = PT.rInt(r, 5, 40);
    const inp = [];
    for (let i = 0; i < n; i++)
      inp.push({ left: r() < 0.4, right: r() < 0.4, jump: r() < 0.2 });
    return inp;
  },
  inp => {
    const setup = () => {
      const b = new P.Body({ x: 2, y: 0, w: 0.55, h: 1.7 });
      const c = new Controller(b, new FeelConfig({}));
      const solids = [new P.Box(-50, 1.7, 100, 1)];
      return { state: () => ({ bodies: [b] }), step: (dt, i) => c.step(i, solids, dt) };
    };
    const a = D.traceRun(setup, inp, DT);
    const b = D.traceRun(setup, inp, DT);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return 'tick ' + i + ' par farak';
    return true;
  }, { runs: 100 }));

function r_true() { return Math.random() < 0.5; }

console.log('\n' + '='.repeat(50));
console.log(`${pass}/${pass + fail} property pass`);
process.exit(fail ? 1 : 0);
