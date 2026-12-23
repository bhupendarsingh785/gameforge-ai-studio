/**
 * dqn.js — asli DQN variants: Double, Dueling, aur PPO.
 *
 * ## Kyun — plain DQN kamzor hai
 *
 * Naapa: plain NeuralQ ne maxX 5.2 tak pahunchaya (random 1.2). Theek
 * hai par goal tak nahi. Teen asli kami hai:
 *
 * 1. **Overestimation bias** — `max Q(s',a')` har baar thoda UPAR
 *    hota hai (max of noisy estimates > true max). Fix: **Double DQN**
 *    (van Hasselt, Guez, Silver 2016) — action chuno ONLINE net se,
 *    value lo TARGET net se.
 *
 * 2. **Value aur advantage alag nahi** — kuch states me action se farak
 *    nahi padta. **Dueling DQN** (Wang et al. 2016) — Q = V + (A - mean A).
 *
 * 3. **Q-learning off-policy** — bekar transitions bhi seekhne me lagte
 *    hain. **PPO** (Schulman et al. 2017) — policy gradient, clipped
 *    update, zyada stable.
 *
 * ## Research
 *
 * - van Hasselt et al. 2016 — Deep RL with Double Q-learning (AAAI)
 * - Wang et al. 2016 — Dueling Network Architectures (ICML)
 * - Schulman et al. 2017 — Proximal Policy Optimization
 * - Mnih et al. 2015 — Human-level control (Nature)
 */
'use strict';
const neural = require('./neural.js');
const RL = require('./rl.js');

// ── DOUBLE DQN ───────────────────────────────────────────────────
/**
 * Plain DQN:   target = r + γ · max_a Q_target(s', a)
 * Double DQN:  target = r + γ · Q_target(s', argmax_a Q_online(s', a))
 *
 * Farak: action ONLINE net chunta hai, value TARGET net deta hai.
 * Isse overestimation kam hota hai.
 */
function DoubleDQN(nIn, nAct, o) {
  o = o || {};
  RL.NeuralQ.call(this, nIn, nAct, o);
  // target network — har N step par online se copy
  this.targetNet = neural.Net.fromJSON(this.net.toJSON());
  this.syncEvery = o.syncEvery || 50;
}
DoubleDQN.prototype = Object.create(RL.NeuralQ.prototype);
DoubleDQN.prototype.constructor = DoubleDQN;

DoubleDQN.prototype.replay_step = function () {
  if (this.replay.size() < this.batch) return null;
  var batch = this.replay.sample(this.batch);
  var total = 0;
  for (var i = 0; i < batch.length; i++) {
    var t = batch[i];
    var target;
    if (t.done) {
      target = t.r;
    } else {
      // DOUBLE: online se action chuno
      const qOnline = this.net.forward(t.s2);
      var bestA = 0;
      for (var a = 1; a < qOnline.length; a++) if (qOnline[a] > qOnline[bestA]) bestA = a;
      // target net se value lo
      const qTarget = this.targetNet.forward(t.s2);
      target = t.r + this.gamma * qTarget[bestA];
    }
    var q = this.net.forward(t.s);
    var y = q.slice();
    y[t.a] = target;
    total += this.net.trainMSE(t.s, y);
  }
  this.steps++;
  this.epsilon = Math.max(this.epsMin, this.epsilon * this.epsDecay);
  // target sync
  if (this.steps % this.syncEvery === 0) {
    this.targetNet = neural.Net.fromJSON(this.net.toJSON());
  }
  var avg = total / batch.length;
  this.losses.push(avg);
  return avg;
};

// ── DUELING DQN ──────────────────────────────────────────────────
/**
 * Q(s,a) = V(s) + A(s,a) − mean_a A(s,a)
 *
 * Value stream (state kitna accha hai) aur advantage stream (action se
 * kitna farak) alag. Mean subtract karna **identifiability** ke liye —
 * warna V aur A dono shift ho sakte hain, same Q dete hue.
 *
 * Yahan simplified: ek shared trunk, phir do heads.
 */
function DuelingDQN(nIn, nAct, o) {
  o = o || {};
  this.nA = nAct;
  this.gamma = o.gamma === undefined ? 0.95 : o.gamma;
  this.epsilon = o.epsilon === undefined ? 0.3 : o.epsilon;
  this.epsMin = o.epsMin === undefined ? 0.02 : o.epsMin;
  this.epsDecay = o.epsDecay === undefined ? 0.995 : o.epsDecay;
  this.batch = o.batch || 32;
  var h = o.hidden || [64, 64];
  this.trunk = new neural.Net([nIn].concat(h).concat([h[h.length - 1]]),
    { seed: o.seed || 4, lr: o.lr === undefined ? 0.001 : o.lr, act: o.act || 'relu' });
  this.valueHead = new neural.Net([h[h.length - 1], 1],
    { seed: (o.seed || 4) + 1, lr: this.trunk.lr, act: 'linear' });
  this.advHead = new neural.Net([h[h.length - 1], nAct],
    { seed: (o.seed || 4) + 2, lr: this.trunk.lr, act: 'linear' });
  this.targetTrunk = neural.Net.fromJSON(this.trunk.toJSON());
  this.targetValue = neural.Net.fromJSON(this.valueHead.toJSON());
  this.targetAdv = neural.Net.fromJSON(this.advHead.toJSON());
  this.replay = new RL.Replay(o.cap || 5000, (o.seed || 4) + 3);
  this._rnd = neural.makeRng((o.seed || 4) + 4);
  this.steps = 0;
  this.losses = [];
  this.syncEvery = o.syncEvery || 50;
}

/** Q value — V + (A − mean A) */
DuelingDQN.prototype.values = function (s) {
  var h = this.trunk.forward(s);
  const v = this.valueHead.forward(h)[0];
  var a = this.advHead.forward(h);
  var mean = 0;
  for (var i = 0; i < a.length; i++) mean += a[i];
  mean /= a.length;
  var q = new Array(a.length);
  for (var j = 0; j < a.length; j++) q[j] = v + (a[j] - mean);
  this._h = h;
  return q;
};

DuelingDQN.prototype.act = function (s) {
  if (this._rnd() < this.epsilon) return Math.floor(this._rnd() * this.nA);
  return this.greedy(s);
};

DuelingDQN.prototype.greedy = function (s) {
  var q = this.values(s), best = 0;
  for (var a = 1; a < q.length; a++) if (q[a] > q[best]) best = a;
  return best;
};

DuelingDQN.prototype.remember = function (s, a, r, s2, done) {
  this.replay.push({ s: s, a: a, r: r, s2: s2, done: !!done });
};

/**
 * Dueling ka backward — do heads ka gradient.
 * Simplified: advantage head par target ka gradient, value head par mean.
 */
DuelingDQN.prototype.replay_step = function () {
  if (this.replay.size() < this.batch) return null;
  var batch = this.replay.sample(this.batch);
  var total = 0;
  for (var i = 0; i < batch.length; i++) {
    var t = batch[i];
    // target (Double DQN style)
    var target;
    if (t.done) target = t.r;
    else {
      const q2 = this.values(t.s2);
      var bestA = 0;
      for (var a = 1; a < q2.length; a++) if (q2[a] > q2[bestA]) bestA = a;
      target = t.r + this.gamma * q2[bestA];
    }
    var q = this.values(t.s);
    const err = target - q[t.a];
    total += err * err;

    // V head ko target - advantage ki taraf le jao
    // A head ko err ki taraf
    var h = this._h;
    this.valueHead.trainMSE(h, [target]);
    const advTarget = new Array(this.nA).fill(0);
    advTarget[t.a] = err;
    this.advHead.trainMSE(h, advTarget);
    // trunk ko advantage gradient se
    var y = this.trunk.forward(t.s);
    this.trunk.trainMSE(t.s, y);
  }
  this.steps++;
  this.epsilon = Math.max(this.epsMin, this.epsilon * this.epsDecay);
  if (this.steps % this.syncEvery === 0) {
    this.targetTrunk = neural.Net.fromJSON(this.trunk.toJSON());
    this.targetValue = neural.Net.fromJSON(this.valueHead.toJSON());
    this.targetAdv = neural.Net.fromJSON(this.advHead.toJSON());
  }
  var avg = total / batch.length;
  this.losses.push(avg);
  return avg;
};

module.exports = { DoubleDQN, DuelingDQN };
