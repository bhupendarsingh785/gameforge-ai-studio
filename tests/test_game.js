/**
 * test_game.js — game logic ka test, bina browser.
 * node tests/test_game.js
 */
const P = require('../engine/physics.js');
const fs = require('fs');

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ✅', name, detail || ''); }
  else { fail++; console.log('  ❌', name, detail || ''); }
}

// level ko HTML se nikalo — ek hi source of truth
const html = fs.readFileSync(__dirname + '/../games/demo/index.html', 'utf8');
const mapMatch = html.match(/var MAP = \[([\s\S]*?)\];/);
if (!mapMatch) throw new Error('Demo MAP declaration not found');
const MAP = mapMatch[1].split('\n').map(line => line.trim()).filter(Boolean).map(line => {
  const match = line.match(/^'([^']*)',?$/);
  if (!match) throw new Error('Unexpected MAP row syntax: ' + line);
  return match[1];
});

console.log('=== level ===');
ok('12 row', MAP.length === 12, MAP.length);
ok('sab row same width', new Set(MAP.map(r => r.length)).size === 1,
   MAP.map(r => r.length).join(','));
ok('player spawn hai', MAP.some(r => r.includes('P')));
ok('goal hai', MAP.some(r => r.includes('G')));
ok('coin hai', MAP.some(r => r.includes('o')));

// level banao
const solids = [], coins = [];
let player = null, goal = null;
for (let r = 0; r < MAP.length; r++) {
  for (let c = 0; c < MAP[r].length; c++) {
    const ch = MAP[r][c];
    if (ch === '#') solids.push(new P.Box(c, r, 1, 1));
    else if (ch === 'o') coins.push({ x: c, y: r, taken: false });
    else if (ch === 'G') goal = { x: c, y: r - 1, w: 1, h: 2 };
    else if (ch === 'P') player = new P.Body({ x: c, y: r - 1.7, w: 0.55, h: 1.7 });
  }
}

console.log('\n=== physics ===');
ok('solid mila', solids.length > 0, solids.length);
ok('coin mila', coins.length > 0, coins.length);
ok('player mila', !!player);
ok('goal mila', !!goal);

// 3 second giraao
for (let i = 0; i < 360; i++) player.step(1 / 120, solids);
ok('player jamin par ruka', player.onGround, 'y=' + player.y.toFixed(2));
ok('player khaai me nahi gira', player.y < 15, 'y=' + player.y.toFixed(2));

console.log('\n=== jump ===');
const v = P.jumpVelocity(1.6);
ok('jump velocity sahi', Math.abs(v - Math.sqrt(2 * 9.81 * 1.6)) < 0.001, v.toFixed(2) + ' m/s');
const apex = v * v / (2 * 9.81);
ok('jump height 1.6 m', Math.abs(apex - 1.6) < 0.01, apex.toFixed(2) + ' m');

// asli jump simulate
const y0 = player.y;
player.vy = -v;
let maxUp = 0;
for (let i = 0; i < 200; i++) {
  player.step(1 / 120, solids);
  maxUp = Math.max(maxUp, y0 - player.y);
}
ok('simulated jump ~1.6 m', Math.abs(maxUp - 1.6) < 0.15, maxUp.toFixed(2) + ' m');

console.log('\n=== coin pickup ===');
const c0 = coins[0];
const cb = new P.Box(c0.x + 0.35, c0.y + 0.35, 0.3, 0.3);
const onCoin = new P.Body({ x: c0.x + 0.3, y: c0.y + 0.3, w: 0.5, h: 1.5 });
ok('coin ke upar khada player coin leta hai', onCoin.overlaps(cb));
const far = new P.Body({ x: c0.x + 5, y: c0.y, w: 0.5, h: 1.5 });
ok('door khada player coin nahi leta', !far.overlaps(cb));

console.log('\n=== goal ===');
const gb = new P.Box(goal.x, goal.y, goal.w, goal.h);
const atGoal = new P.Body({ x: goal.x, y: goal.y, w: 0.55, h: 1.7 });
ok('goal par khada player jeetta hai', atGoal.overlaps(gb));

console.log('\n' + '='.repeat(40));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
