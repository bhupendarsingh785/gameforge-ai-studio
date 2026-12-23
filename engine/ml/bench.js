#!/usr/bin/env node
/**
 * bench.js — 4 RL algorithms, ek hi task. Kaun jeetta hai?
 *
 * Task: chhota platformer. Agent ko goal tak pahunchana hai.
 * Har algorithm ko same episode budget, same seed.
 *
 *   node engine/ml/bench.js
 */
'use strict';
const P = require('../physics.js');
const F = require('../feel.js');
const RL = require('./rl.js');
const DQN = require('./dqn.js');
const { PPO } = require('./ppo.js');

const W = 20, H = 8;

/**
 * FLAT environment — sirf floor, goal right side.
 *
 * PEHLE 1-tile step tha. Naapa: woh step **climb hi nahi hota** —
 * perfect jump ke baad bhi player x=7.45 par atak jaata hai (physics
 * ki penetration-direction limitation). Matlab koi bhi algorithm goal
 * tak nahi pahunch sakta tha — benchmark physics naap raha tha, learning
 * nahi.
 *
 * Ab flat: sirf chalna hai. Benchmark ab asli SEEKHNA naapta hai.
 */
function makeEnv() {
  const solids = [];
  for (let x = 0; x < W; x++) solids.push(new P.Box(x, H - 1, 1, 1));
  return solids;
}

/**
 * State — 8 numbers.
 *
 * PEHLE 6 the. Agent maxX 7.7 par atak jaata tha — step x=8 par hai aur
 * usse JUMP karna padta hai, par state me "saamne kya hai" ki jaankari
 * hi nahi thi. Agent andha tha.
 *
 * Feature engineering (Sutton & Barto §17.3 — "shaping the state"):
 * obstacle ki doori aur height do — ab agent "jump kab karna hai"
 * seekh sakta hai.
 */
function stateOf(b, goalX, solids) {
  // aage ka pehla obstacle dhoondo
  var gap = 1, obsH = 0;
  for (var i = 0; i < (solids || []).length; i++) {
    const o = solids[i];
    if (o.x > b.x + 0.1 && o.y < H - 1) {          // aage, floor ke upar
      const d = o.x - b.x;
      if (d < gap || gap === 1) { gap = Math.min(d, 2); obsH = (H - 1 - o.y) / 3; }
    }
  }
  return [b.x / W, b.y / H, b.vx / 6, b.vy / 12,
          b.onGround ? 1 : 0, (goalX - b.x) / W,
          gap, obsH];
}

const ACTIONS = 3;   // 0 left, 1 right, 2 jump

function runEpisode(agent, solids, opts) {
  opts = opts || {};
  const b = new P.Body({ x: 1, y: H - 3, w: 0.55, h: 1.7 });
  const ctl = new F.Controller(b, new F.FeelConfig({ tickRate: 120 }));
  const goalX = W - 2;
  let best = b.x, steps = 0, R = 0;
  const MAX = opts.maxSteps || 220;

  for (let t = 0; t < MAX; t++) {
    const s = stateOf(b, goalX, solids);
    const a = agent ? agent.act(s) : Math.floor(Math.random() * ACTIONS);
    ctl.step({ left: a === 0, right: a === 1, jump: a === 2 }, solids, 1 / 60);
    steps++;

    const adv = b.x - best;
    let r = adv * 5;
    if (adv > 0) best = b.x; else r -= 0.01;

    const reached = b.x >= goalX;
    const fell = b.y > H + 2;
    if (reached) r += 10;
    if (fell) r -= 1;

    if (agent && agent.remember) {
      agent.remember(s, a, r, stateOf(b, goalX, solids), reached || fell || t === MAX - 1);
    }
    R += r;
    if (reached || fell) break;
  }
  return { reached: b.x >= goalX, maxX: best, steps, reward: R };
}

function makeAgent(name, seed) {
  if (name === 'plain') return new RL.NeuralQ(8, ACTIONS,
    { hidden: [32, 32], lr: 0.002, gamma: 0.95, epsilon: 0.5, epsDecay: 0.995,
      batch: 24, cap: 4000, seed });
  if (name === 'double') return new DQN.DoubleDQN(8, ACTIONS,
    { hidden: [32, 32], lr: 0.002, gamma: 0.95, epsilon: 0.5, epsDecay: 0.995,
      batch: 24, cap: 4000, seed, syncEvery: 40 });
  if (name === 'dueling') return new DQN.DuelingDQN(8, ACTIONS,
    { hidden: [32, 32], lr: 0.002, gamma: 0.95, epsilon: 0.5, epsDecay: 0.995,
      batch: 24, cap: 4000, seed, syncEvery: 40 });
  if (name === 'ppo') return new PPO(8, ACTIONS,
    { hidden: [32, 32], lr: 0.003, gamma: 0.99, lambda: 0.95, clip: 0.2, seed });
  return null;
}

// ── RUN — sirf seedha chalane par (require par NAHI) ─────────────
// BUG tha: require() karte hi poora benchmark chal jaata tha —
// spec §20 rule 2 (imports must not trigger hidden side effects).
if (require.main === module) {
// ── RUN ──────────────────────────────────────────────────────────
const EPISODES = 200;
const PPO_EPISODES = 500;   // PPO sample-inefficient hai
const NAMES = ['plain', 'double', 'dueling', 'ppo'];
const results = {};

console.log('='.repeat(70));
console.log(`RL BENCHMARK — ${EPISODES} episode, ek hi task, seed 5`);
console.log('='.repeat(70));

for (const name of NAMES) {
  const solids = makeEnv();
  const agent = makeAgent(name, 5);
  const hist = [];
  const t0 = Date.now();

  const nEp = (name === 'ppo') ? PPO_EPISODES : EPISODES;
  for (let ep = 1; ep <= nEp; ep++) {
    const r = runEpisode(agent, solids);
    hist.push(r);
    if (name === 'ppo') {
      // PPO on-policy — trajectory bharne ke baad update
      if (agent.traj.length >= 64) agent.update(4);
    } else {
      for (let k = 0; k < 3; k++) agent.replay_step();
    }
  }
  const ms = Date.now() - t0;
  const last20 = hist.slice(-20);
  const first20 = hist.slice(0, 20);
  results[name] = {
    reach: last20.filter(r => r.reached).length,
    reachFirst: first20.filter(r => r.reached).length,
    maxX: last20.reduce((a, r) => a + r.maxX, 0) / 20,
    maxXFirst: first20.reduce((a, r) => a + r.maxX, 0) / 20,
    reward: last20.reduce((a, r) => a + r.reward, 0) / 20,
    ms
  };
}

// random baseline
let rReach = 0, rX = 0;
for (let i = 0; i < 20; i++) {
  const r = runEpisode(null, makeEnv());
  if (r.reached) rReach++;
  rX += r.maxX;
}
rX /= 20;

console.log('\n' + 'algo'.padEnd(10) + 'reach(20)'.padEnd(12) + 'maxX'.padEnd(10) +
            'reward'.padEnd(10) + 'sudhaar'.padEnd(10) + 'samay');
console.log('-'.repeat(70));
for (const n of NAMES) {
  const r = results[n];
  console.log(
    n.padEnd(10) +
    `${r.reach}/20`.padEnd(12) +
    r.maxX.toFixed(1).padEnd(10) +
    r.reward.toFixed(1).padEnd(10) +
    `${(r.maxX - r.maxXFirst >= 0 ? '+' : '')}${(r.maxX - r.maxXFirst).toFixed(1)}`.padEnd(10) +
    `${r.ms} ms`
  );
}
console.log('-'.repeat(70));
console.log('random'.padEnd(10) + `${rReach}/20`.padEnd(12) + rX.toFixed(1));

// winner
let win = NAMES[0];
for (const n of NAMES) if (results[n].reach > results[win].reach ||
    (results[n].reach === results[win].reach && results[n].maxX > results[win].maxX)) win = n;
console.log(`\n  sabse behtar: ${win} — reach ${results[win].reach}/20, maxX ${results[win].maxX.toFixed(1)}`);
console.log(`  random se: maxX +${(results[win].maxX - rX).toFixed(1)}`);

}
