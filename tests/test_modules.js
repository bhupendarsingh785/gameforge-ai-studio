/**
 * test_modules.js — har engine module load + basic operation.
 *
 * ## Kyun
 *
 * BUG tha: self-upgrade ke `var -> const` ne jps.js me `s` ko const
 * bana diya jo reassign hota tha. Sab 30 test pass the — par koi bhi
 * JPS ko actually nahi chalata tha. Crash sirf system-test.html me
 * dikha (browser me).
 *
 * Yeh test har module ko LOAD karta hai aur ek basic operation chalata
 * hai. Agar koi module crash kare, yahan pakda jayega.
 */
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(n, fn) {
  try {
    const r = fn();
    if (r === false) { fail++; console.log('  ❌', n, '(false)'); }
    else { pass++; console.log('  ✅', n); }
  } catch (e) {
    fail++; console.log('  ❌', n, '->', e.message.slice(0, 60));
  }
}

const ROOT = path.join(__dirname, '..');

// har engine module
const mods = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const fp = path.join(d, e.name);
    if (e.isDirectory()) walk(fp);
    else if (e.name.endsWith('.js')) mods.push(fp);
  }
})(path.join(ROOT, 'engine'));

console.log(`=== LOAD — ${mods.length} module ===`);
for (const fp of mods) {
  const rel = path.relative(ROOT, fp);
  ok('load ' + rel, () => { require(fp); return true; });
}

console.log('\n=== SMOKE — asli operations ===');
const P = require('../engine/physics.js');
const F = require('../engine/feel.js');
const PF = require('../engine/ai/pathfind.js');
const J = require('../engine/ai/jps.js');
const K = require('../engine/ai/kalman.js');
const N = require('../engine/ml/neural.js');
const S = require('../engine/spatial.js');

function grid() {
  const g = [];
  for (let y = 0; y < 20; y++) { const r = []; for (let x = 0; x < 20; x++) r.push(0); g.push(r); }
  for (let w = 2; w < 18; w++) g[10][w] = 1;
  g[10][10] = 0;
  return g;
}

ok('physics Body.step', () => {
  const b = new P.Body({ x: 0, y: 0, w: 1, h: 1 });
  b.step(1 / 60, [new P.Box(0, 10, 5, 1)]);
  return isFinite(b.y);
});

ok('feel Controller.step', () => {
  const b = new P.Body({ x: 1, y: 5, w: 0.55, h: 1.7 });
  const c = new F.Controller(b, new F.FeelConfig({ tickRate: 120 }));
  for (let i = 0; i < 10; i++) c.step({ right: true }, [], 1 / 60);
  return isFinite(b.x);
});

// YEH test jps.js ka crash pakadta hai
ok('A* findPath chalta hai', () => {
  const p = PF.findPath(grid(), { x: 0, y: 0 }, { x: 19, y: 19 });
  return p && p.length > 0;
});

ok('JPS findPath chalta hai', () => {
  const p = J.findPath(grid(), { x: 0, y: 0 }, { x: 19, y: 19 });
  return p && p.length > 0;
});

ok('JPS start=goal', () => {
  const p = J.findPath(grid(), { x: 5, y: 5 }, { x: 5, y: 5 });
  return Array.isArray(p);
});

ok('Kalman update', () => {
  const k = new K.Kalman1D({ x: 0, p: 1, q: 0.5, r: 1 });
  for (let i = 0; i < 5; i++) k.update(1);
  return isFinite(k.x);
});

ok('neural forward', () => {
  const net = new N.Net([4, 8, 2], { seed: 1 });
  const o = net.forward([0.1, 0.2, 0.3, 0.4]);
  return o.length === 2 && o.every(isFinite);
});

ok('neural train', () => {
  const net = new N.Net([2, 4, 1], { seed: 1, lr: 0.1 });
  const l = net.trainMSE([0.5, 0.5], [1]);
  return isFinite(l);
});

ok('spatial hash', () => {
  const h = new S.SpatialHash(4);
  h.build([new P.Box(0, 0, 1, 1), new P.Box(5, 5, 1, 1)]);
  return true;
});

console.log('\n=== INPUT GUARDS — testgen ne pakde ===');
const SLAM = require('../engine/ai/slam.js');
const RS = require('../engine/vision/ransac.js');
const FV = require('../engine/vision/features.js');

ok('chi2(0) NaN nahi', () => {
  const v = SLAM.chi2(0);
  return !Number.isNaN(v);
});

ok('chi2(-5) NaN nahi', () => {
  const v = SLAM.chi2(-5);
  return !Number.isNaN(v);
});

ok('chi2(1) sahi value', () => {
  return Math.abs(SLAM.chi2(1) - 3.841) < 0.01;
});

ok('pointError missing fields -> Infinity', () => {
  const v = RS.pointError({ a: 1, b: 0, tx: 0, ty: 0, scale: 1 }, {});
  return v === Infinity;
});

ok('pointError valid -> finite', () => {
  const M = { a: 1, b: 0, tx: 0, ty: 0, scale: 1 };
  const v = RS.pointError(M, { x1: 1, y1: 1, x2: 1, y2: 1 });
  return isFinite(v);
});

ok('icAngle missing -> 0 (crash nahi)', () => {
  const v = FV.icAngle(null, undefined, undefined);
  return v === 0 || isFinite(v);
});

console.log('\n=== CORE — Input / Camera / Loop ===');
{
  const C = require('../engine/core.js');

  // ASLI API — Input me left()/right()/jump()/jumpPressed()/endFrame() hain,
  // keyDown/keyUp NAHI. Camera me setBounds/follow/lead/bounds hain.
  // (Pehle maine API assume kiya tha — test ne pakda.)
  // NOTE: left/right/jump BOOLEAN PROPERTIES hain, methods nahi.
  ok('Input banta hai', () => {
    const i = new C.Input();
    return typeof i.left === 'boolean' && typeof i.jump === 'boolean';
  });

  ok('Input left/right boolean', () => {
    const i = new C.Input();
    return typeof i.left === 'boolean' && typeof i.right === 'boolean';
  });

  ok('Input jump + jumpPressed', () => {
    const i = new C.Input();
    return typeof i.jump === 'boolean' && typeof i.jumpPressed === 'boolean';
  });

  ok('Input endFrame chalta hai', () => {
    const i = new C.Input();
    i.endFrame();
    return true;
  });

  ok('Camera banta hai', () => {
    const c = new C.Camera(800, 600);
    return c && typeof c.x === 'number' && typeof c.y === 'number';
  });

  ok('Camera follow', () => {
    const c = new C.Camera(800, 600);
    c.follow({ x: 500, y: 300, w: 20, h: 20 }, 1);
    return isFinite(c.x) && isFinite(c.y);
  });

  ok('Camera setBounds', () => {
    const c = new C.Camera(800, 600);
    c.setBounds(0, 0, 2000, 2000);
    c.follow({ x: -500, y: -500, w: 20, h: 20 }, 1);
    return isFinite(c.x) && isFinite(c.y);
  });

  ok('Camera vw/vh', () => {
    const c = new C.Camera(800, 600);
    return c.vw === 800 && c.vh === 600;
  });

  ok('STEP constant', () => {
    return typeof C.STEP === 'number' && C.STEP > 0;
  });

  ok('Loop banta hai', () => {
    const l = new C.Loop(() => {}, 60);
    return l && typeof l.start === 'function';
  });

  // NOTE: Loop me tick() nahi hai — sirf start()/stop() (rAF based).
  // Browser me chalta hai. Node me sirf API ka hona check kar sakte hain.
  ok('Loop start/stop API', () => {
    const l = new C.Loop(() => {}, 60);
    return typeof l.start === 'function' && typeof l.stop === 'function';
  });
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
