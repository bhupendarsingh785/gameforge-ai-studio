/** test_ml.js — neural net + RL. */
const N = require('../engine/ml/neural.js');
const RL = require('../engine/ml/rl.js');
let pass = 0, fail = 0;
function ok(n, c, d) { c ? (pass++, console.log('  ✅', n, d || '')) : (fail++, console.log('  ❌', n, d || '')); }

console.log('=== NEURAL — basics ===');
{
  const net = new N.Net([2, 4, 1], { seed: 1, lr: 0.1, act: 'tanh' });
  ok('layers bane', net.layers.length === 2, net.layers.length + '');
  ok('layer sizes sahi', net.layers[0].nIn === 2 && net.layers[0].nOut === 4);
  const out = net.predict([0.5, 0.5]);
  ok('predict 1 number', out.length === 1, out[0].toFixed(3));
  ok('finite output', isFinite(out[0]));
}

console.log('\n=== NEURAL — XOR seekhna ===');
{
  const X = [[0, 0], [0, 1], [1, 0], [1, 1]], y = [[0], [1], [1], [0]];
  const net = new N.Net([2, 8, 1], { seed: 42, lr: 0.1, act: 'tanh' });
  for (let e = 0; e < 3000; e++) for (let i = 0; i < 4; i++) net.trainMSE(X[i], y[i]);
  const avgLoss = net.lossHistory.slice(-100).reduce((a, b) => a + b, 0) / 100;
  ok('XOR loss < 0.1', avgLoss < 0.1, avgLoss.toFixed(4));
  const preds = X.map(x => net.predict(x)[0]);
  ok('0,0 -> ~0', Math.abs(preds[0]) < 0.3, preds[0].toFixed(2));
  ok('0,1 -> ~1', Math.abs(preds[1] - 1) < 0.3, preds[1].toFixed(2));
  ok('1,0 -> ~1', Math.abs(preds[2] - 1) < 0.3, preds[2].toFixed(2));
  ok('1,1 -> ~0', Math.abs(preds[3]) < 0.3, preds[3].toFixed(2));
}

console.log('\n=== NEURAL — classification ===');
{
  // 2 class: x<0.5 = class 0, warna 1
  const X = [], y = [];
  for (let i = 0; i < 200; i++) {
    const a = Math.random(), b = Math.random();
    X.push([a, b]); y.push(a < 0.5 ? 0 : 1);
  }
  const net = new N.Net([2, 16, 2], { seed: 7, lr: 0.01, act: 'relu', outAct: 'linear' });
  for (let e = 0; e < 200; e++) for (let i = 0; i < X.length; i++) net.trainCE(X[i], y[i]);
  const acc = net.accuracy(X, y);
  ok('accuracy > 90%', acc > 0.9, (acc * 100).toFixed(0) + '%');
}

console.log('\n=== NEURAL — save/load ===');
{
  const a = new N.Net([3, 5, 2], { seed: 3, lr: 0.01 });
  const j = a.toJSON();
  const b = N.Net.fromJSON(j);
  const x = [0.1, 0.5, 0.9];
  const pa = a.predict(x), pb = b.predict(x);
  ok('save/load same output', pa.every((v, i) => Math.abs(v - pb[i]) < 1e-12));
  ok('sizes save hue', JSON.stringify(j.sizes) === JSON.stringify([3, 5, 2]));
}

console.log('\n=== NEURAL — determinism ===');
{
  const a = new N.Net([2, 4, 1], { seed: 99 });
  const b = new N.Net([2, 4, 1], { seed: 99 });
  ok('same seed = same weights', a.layers[0].W[0].every((v, i) => v === b.layers[0].W[0][i]));
  const c = new N.Net([2, 4, 1], { seed: 100 });
  ok('alag seed = alag weights', a.layers[0].W[0][0] !== c.layers[0].W[0][0]);
}

console.log('\n=== RL — tabular Q ===');
{
  const q = new RL.TabularQ(5, 2, { alpha: 0.2, gamma: 0.9, epsilon: 0.3, seed: 5 });
  ok('Q table bana', q.Q.length === 5 && q.Q[0].length === 2);
  for (let ep = 0; ep < 500; ep++) {
    let s = 2;
    for (let t = 0; t < 20; t++) {
      const a = q.act(s);
      const s2 = a === 1 ? Math.min(4, s + 1) : Math.max(0, s - 1);
      const r = s2 === 4 ? 1 : (s2 === 0 ? -1 : 0);
      const done = s2 === 4 || s2 === 0;
      q.learn(s, a, r, s2, done);
      s = s2; if (done) break;
    }
  }
  ok('goal ki taraf jaana seekha', q.bestAction(2) === 1, 'action ' + q.bestAction(2));
  ok('trap se door', q.Q[1][1] > q.Q[1][0], q.Q[1][1].toFixed(2) + ' > ' + q.Q[1][0].toFixed(2));
}

console.log('\n=== RL — replay buffer ===');
{
  const r = new RL.Replay(10, 1);
  for (let i = 0; i < 25; i++) r.push({ i });
  ok('capacity respect', r.size() === 10, r.size() + '');
  const s = r.sample(5);
  ok('sample size', s.length === 5);
  ok('sample me valid data', s.every(x => x && typeof x.i === 'number'));
}

console.log('\n=== RL — NeuralQ ===');
{
  const agent = new RL.NeuralQ(4, 3, { hidden: [8], lr: 0.01, seed: 2, batch: 4 });
  ok('net bana', agent.net.layers.length === 2);
  const a = agent.act([0.1, 0.2, 0.3, 0.4]);
  ok('action valid', a >= 0 && a < 3, String(a));
  for (let i = 0; i < 20; i++)
    agent.remember([Math.random(), Math.random(), 0, 0], i % 3, 1, [Math.random(), Math.random(), 0, 0], false);
  const loss = agent.replay_step();
  ok('replay step chala', loss !== null && isFinite(loss), loss === null ? 'null' : loss.toFixed(4));
  ok('epsilon ghata', agent.epsilon < 0.2, agent.epsilon.toFixed(3));
}

console.log('\n=== MODERN ACTIVATIONS ===');
{
  ok('leaky relu', Math.abs(N.ACT.leaky.f(-1) + 0.01) < 1e-9, N.ACT.leaky.f(-1).toFixed(3));
  ok('elu', Math.abs(N.ACT.elu.f(0)) < 1e-9 && N.ACT.elu.f(-1) < 0);
  ok('gelu(0) = 0', Math.abs(N.ACT.gelu.f(0)) < 1e-9);
  ok('gelu(1) ~ 0.841', Math.abs(N.ACT.gelu.f(1) - 0.841) < 0.01, N.ACT.gelu.f(1).toFixed(3));
  ok('gelu(-1) ~ -0.159', Math.abs(N.ACT.gelu.f(-1) + 0.159) < 0.01, N.ACT.gelu.f(-1).toFixed(3));
}

console.log('\n=== trainGrad — policy gradient ===');
{
  const net = new N.Net([2, 4, 3], { seed: 1, lr: 0.1, act: 'tanh', outAct: 'linear' });
  const x = [0.5, 0.5];
  const before = net.forward(x);
  net.trainGrad(x, [0, -1, 0]);          // action 1 badhao
  const after = net.forward(x);
  ok('action 1 badha', after[1] > before[1], before[1].toFixed(2) + ' -> ' + after[1].toFixed(2));
  ok('baaki ghate', after[0] < before[0] && after[2] < before[2]);
}

console.log('\n=== DOUBLE DQN ===');
{
  const D = require('../engine/ml/dqn.js');
  const d = new D.DoubleDQN(4, 3, { hidden: [16], seed: 1, batch: 4, syncEvery: 10 });
  ok('target net alag hai', d.targetNet !== d.net);
  for (let i = 0; i < 20; i++)
    d.remember([Math.random(), Math.random(), 0, 0], i % 3, 1,
               [Math.random(), Math.random(), 0, 0], false);
  const loss = d.replay_step();
  ok('replay step chala', loss !== null && isFinite(loss), loss === null ? 'null' : loss.toFixed(3));
  // 10 step ke baad target sync
  for (let k = 0; k < 15; k++) d.replay_step();
  ok('target sync hua', d.steps >= 10, d.steps + ' step');
}

console.log('\n=== DUELING DQN ===');
{
  const D = require('../engine/ml/dqn.js');
  const q = new D.DuelingDQN(4, 3, { hidden: [16], seed: 2, batch: 4 });
  const v = q.values([0.1, 0.2, 0.3, 0.4]);
  ok('Q values bane', v.length === 3, v.map(x => x.toFixed(2)).join(','));
  ok('sab finite', v.every(isFinite));
  // dueling ka math: mean advantage subtract hota hai -> Q ka mean = V
  ok('trunk alag hai', q.trunk !== q.valueHead);
  ok('value + adv heads', !!q.valueHead && !!q.advHead);
}

console.log('\n=== PPO ===');
{
  const { PPO } = require('../engine/ml/ppo.js');
  const p = new PPO(4, 3, { hidden: [16], seed: 1 });
  const pr = p.probs([0.1, 0.2, 0.3, 0.4]);
  ok('probs sum = 1', Math.abs(pr.reduce((a, b) => a + b, 0) - 1) < 1e-9,
     pr.reduce((a, b) => a + b, 0).toFixed(6));
  ok('probs positive', pr.every(x => x >= 0));
  for (let i = 0; i < 40; i++)
    p.remember([Math.random(), Math.random(), 0, 0], i % 3, Math.random(),
               [Math.random(), Math.random(), 0, 0], false);
  const loss = p.update(2);
  ok('update chala', loss !== null && isFinite(loss), loss === null ? 'null' : loss.toFixed(4));
  ok('traj reset', p.traj.length === 0);
  ok('entropy naapa', p.entropy > 0, p.entropy.toFixed(3));
}

console.log('\n=== DQN — gehra (coverage ke liye) ===');
{
  const D = require('../engine/ml/dqn.js');

  // DoubleDQN — poora loop
  const d = new D.DoubleDQN(4, 3, { hidden: [8, 8], seed: 1, batch: 4, syncEvery: 5, lr: 0.01 });
  for (let ep = 0; ep < 30; ep++) {
    for (let i = 0; i < 6; i++) {
      const s1 = [Math.random(), Math.random(), Math.random(), Math.random()];
      const s2 = [Math.random(), Math.random(), Math.random(), Math.random()];
      d.remember(s1, i % 3, Math.random() - 0.5, s2, i === 5);
    }
    d.replay_step();
  }
  ok('DoubleDQN 30 episode', d.steps > 0, d.steps + ' step');
  ok('DoubleDQN epsilon ghata', d.epsilon < 0.3, d.epsilon.toFixed(3));
  ok('DoubleDQN losses', d.losses.length > 0, d.losses.length + '');
  ok('DoubleDQN greedy', [0, 1, 2].includes(d.greedy([0.1, 0.2, 0.3, 0.4])));
  ok('DoubleDQN values', d.values([0.1, 0.2, 0.3, 0.4]).length === 3);

  // DuelingDQN — poora loop
  const q = new D.DuelingDQN(4, 3, { hidden: [8], seed: 2, batch: 4, syncEvery: 5, lr: 0.01 });
  for (let ep = 0; ep < 20; ep++) {
    for (let i = 0; i < 6; i++) {
      const s1 = [Math.random(), Math.random(), Math.random(), Math.random()];
      const s2 = [Math.random(), Math.random(), Math.random(), Math.random()];
      q.remember(s1, i % 3, Math.random() - 0.5, s2, i === 5);
    }
    q.replay_step();
  }
  ok('DuelingDQN steps', q.steps > 0, q.steps + ' step');
  ok('DuelingDQN epsilon ghata', q.epsilon < 0.3, q.epsilon.toFixed(3));
  ok('DuelingDQN greedy', [0, 1, 2].includes(q.greedy([0.1, 0.2, 0.3, 0.4])));
  ok('DuelingDQN target sync', q.targetTrunk !== q.trunk);
  ok('DuelingDQN values finite', q.values([0.5, 0.5, 0.5, 0.5]).every(isFinite));

  // target sync trigger
  const d2 = new D.DoubleDQN(3, 2, { hidden: [4], seed: 3, batch: 2, syncEvery: 2 });
  for (let i = 0; i < 12; i++)
    d2.remember([0.1, 0.2, 0.3], i % 2, 1, [0.4, 0.5, 0.6], false);
  for (let k = 0; k < 8; k++) d2.replay_step();
  ok('DoubleDQN sync hua', d2.steps >= 2, d2.steps + ' step');
}

console.log('\n=== PPO — gehra ===');
{
  const { PPO } = require('../engine/ml/ppo.js');
  const p = new PPO(4, 3, { hidden: [8], seed: 5, gamma: 0.99, lambda: 0.95, clip: 0.2 });
  for (let round = 0; round < 5; round++) {
    for (let i = 0; i < 40; i++) {
      const s1 = [Math.random(), Math.random(), Math.random(), Math.random()];
      const s2 = [Math.random(), Math.random(), Math.random(), Math.random()];
      p.remember(s1, i % 3, Math.random(), s2, i === 39);
    }
    p.update(2);
  }
  ok('PPO 5 round', p.steps === 5, p.steps + ' update');
  ok('PPO losses', p.losses.length === 5, p.losses.length + '');
  ok('PPO entropy positive', p.entropy > 0, p.entropy.toFixed(3));
  ok('PPO greedy valid', [0, 1, 2].includes(p.greedy([0.1, 0.2, 0.3, 0.4])));
  ok('PPO probs sum 1', Math.abs(p.probs([0.5, 0.5, 0.5, 0.5]).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  ok('PPO khaali update null', p.update() === null);
}

console.log('\n=== RISK — features ===');
{
  const F = require('../engine/ml/features.js');
  const src = 'function a(){ if(x){ for(let i=0;i<10;i++){ y++; } } }';
  const f = F.fileFeatures(src, 'x.js', true);
  ok('LOC gina', f.loc > 0, f.loc + '');
  ok('functions gine', f.fns >= 1, f.fns + '');
  ok('branches gine', f.branches > 0, f.branches + '');
  ok('nesting gina', f.maxNesting > 0, f.maxNesting + '');
  ok('complexity', f.complexity > 0, f.complexity + '');
  ok('hasTest', f.hasTest === 1);
  const v = F.toVector(f);
  ok('vector 11', v.length === 11, v.length + '');
  ok('vector finite', v.every(x => isFinite(x)));
}

console.log('\n=== RISK — dataset + train ===');
{
  const R = require('../engine/ml/risk.js');
  const data = R.buildDataset(process.cwd());
  ok('dataset bana', data.length > 10, data.length + ' file');
  ok('label 0..1', data.every(d => d.label >= 0 && d.label <= 1));
  ok('vec 11', data.every(d => d.vec.length === 11));

  // chhote data par linear chunna chahiye
  const m = R.trainAuto(data, {});
  ok('chhote data -> linear', m.kind === 'linear', m.kind);
  ok('MAE < 0.2', m.stats.mae < 0.2, m.stats.mae);
  ok('rankAcc > 0.5', m.stats.rankAcc > 0.5, m.stats.rankAcc);
  const p = m.predict(data[0].vec);
  ok('predict 0..1', p >= 0 && p <= 1, p.toFixed(3));
}

console.log('\n' + '='.repeat(48));
console.log(`${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
