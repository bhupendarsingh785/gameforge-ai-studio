/**
 * train.js — asli game par RL training + benchmarking.
 *
 * Ek chhota platformer environment banao, NeuralQ agent ko khilao, aur
 * naapo ki woh seekhta hai ya nahi.
 *
 *   node engine/ml/train.js
 */
'use strict';
const P = require('../physics.js');
const F = require('../feel.js');
const RL = require('./rl.js');

// ── ENVIRONMENT — chhota platformer ──────────────────────────────
const W = 20, H = 8;
function makeEnv(seed) {
  // SEEDHA RASTA — flat floor + ek chhota step. Pehle random platforms
  // the aur agent x=2.4 par atak jaata tha (raasta hi nahi tha).
  // Ab seekhne ka rasta saaf hai: seedha chalte jao.
  const solids = [];
  for (let x = 0; x < W; x++) solids.push(new P.Box(x, H - 1, 1, 1));
  // ek chhota step jise jump karna pade
  solids.push(new P.Box(8, H - 2, 1, 1));
  return solids;
}

/** State — 6 numbers, sab 0..1 ke aas paas (network ke liye). */
function stateOf(b, goalX) {
  return [
    b.x / W,
    b.y / H,
    b.vx / 6,
    b.vy / 12,
    b.onGround ? 1 : 0,
    (goalX - b.x) / W
  ];
}

function runEpisode(agent, solids, opts) {
  opts = opts || {};
  const b = new P.Body({ x: 1, y: H - 3, w: 0.55, h: 1.7 });
  const ctl = new F.Controller(b, new F.FeelConfig({ tickRate: 120 }));
  const goalX = W - 2;
  let best = b.x, steps = 0, totalR = 0;
  const MAX = opts.maxSteps || 240;

  for (let t = 0; t < MAX; t++) {
    const s = stateOf(b, goalX);
    const a = agent ? agent.act(s) : Math.floor(Math.random() * 3);
    // 0 = left, 1 = right, 2 = jump
    ctl.step({ left: a === 0, right: a === 1, jump: a === 2 }, solids, 1 / 60);
    steps++;

    // reward — aage badhna accha, peeche jaana bura
    // REWARD SHAPING — aage badhna accha, rukna thoda bura, peeche bura.
    // Pehle sirf "advanced" tha — agent ruk kar 0 reward le leta tha.
    const advanced = b.x - best;
    let r = advanced * 5;
    if (advanced > 0) best = b.x;
    else r -= 0.01;                        // rukna/time bitana halka bura
    if (b.y > H + 2) { r -= 1; break; }              // gir gaya
    if (b.x >= goalX) { r += 10; break; }            // goal

    if (agent && agent.remember) {
      const s2 = stateOf(b, goalX);
      const done = b.x >= goalX || b.y > H + 2 || t === MAX - 1;
      agent.remember(s, a, r, s2, done);
    }
    totalR += r;
  }
  return { reached: b.x >= goalX, maxX: best, steps, reward: totalR };
}

// ── TRAIN — sirf seedha chalane par (require par NAHI) ───────────
// BUG tha: require() karte hi poora training chal jaata tha.
if (require.main === module) {
// ── TRAIN ─────────────────────────────────────────────────────────
console.log('='.repeat(60));
console.log('RL TRAINING — NeuralQ asli platformer par');
console.log('='.repeat(60));

const solids = makeEnv(9);
const agent = new RL.NeuralQ(6, 3, {
  hidden: [32, 32], lr: 0.002, gamma: 0.95,
  epsilon: 0.5, epsDecay: 0.997, epsMin: 0.05,
  batch: 24, cap: 3000, seed: 5
});

const EPISODES = 120;
const results = [];
let t0 = Date.now();

for (let ep = 1; ep <= EPISODES; ep++) {
  const res = runEpisode(agent, solids, { maxSteps: 200 });
  // learning step
  for (let k = 0; k < 3; k++) agent.replay_step();
  results.push(res);
  if (ep % 20 === 0) {
    const recent = results.slice(-20);
    const reach = recent.filter(r => r.reached).length;
    const avgX = recent.reduce((a, r) => a + r.maxX, 0) / recent.length;
    const avgR = recent.reduce((a, r) => a + r.reward, 0) / recent.length;
    console.log(`  ep ${String(ep).padStart(3)}: reach ${reach}/20 | avg maxX ${avgX.toFixed(1)} | avg reward ${avgR.toFixed(2)} | eps ${agent.epsilon.toFixed(2)}`);
  }
}

const ms = Date.now() - t0;
const first = results.slice(0, 20), last = results.slice(-20);
const fReach = first.filter(r => r.reached).length;
const lReach = last.filter(r => r.reached).length;
const fX = first.reduce((a, r) => a + r.maxX, 0) / 20;
const lX = last.reduce((a, r) => a + r.maxX, 0) / 20;

console.log('\n-- nateeja --');
console.log(`  pehle 20 episode: reach ${fReach}/20, avg maxX ${fX.toFixed(1)}`);
console.log(`  aakhri 20 episode: reach ${lReach}/20, avg maxX ${lX.toFixed(1)}`);
console.log(`  sudhaar: maxX ${(lX - fX >= 0 ? '+' : '')}${(lX - fX).toFixed(1)} | reach ${lReach - fReach >= 0 ? '+' : ''}${lReach - fReach}`);
console.log(`  samay: ${ms} ms | replay ${agent.replay.size()} | steps ${agent.steps}`);
console.log(`  ${lX > fX ? '✅ SEEKHA' : '❌ nahi seekha'}`);

// random baseline
let rReach = 0, rX = 0;
for (let i = 0; i < 20; i++) {
  const r = runEpisode(null, solids, { maxSteps: 200 });
  if (r.reached) rReach++;
  rX += r.maxX;
}
rX /= 20;
console.log(`\n  random baseline: reach ${rReach}/20, avg maxX ${rX.toFixed(1)}`);
console.log(`  trained vs random: maxX ${(lX - rX >= 0 ? '+' : '')}${(lX - rX).toFixed(1)}`);

}
