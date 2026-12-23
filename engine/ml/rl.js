/**
 * rl.js — Reinforcement Learning. Q-learning + neural Q-network.
 *
 * ## Kyun
 *
 * Spec §3: "Reinforcement Learning." Game AI ko **khud seekhna** chahiye
 * kaun sa action accha hai — haath se rules likhne ke bajaye.
 *
 * ## Do tarike
 *
 * 1. **Tabular Q-learning** — chhote discrete state me sabse simple aur
 *    reliable. (Watkins 1989)
 * 2. **Neural Q (DQN-lite)** — bade/continuous state ke liye. (Mnih et al.
 *    2015, Nature — DQN)
 *
 * ## Formula
 *
 *   Q(s,a) <- Q(s,a) + α [ r + γ·max Q(s',a') − Q(s,a) ]
 *
 *   α = learning rate, γ = discount (future ki value)
 *   ε-greedy: thoda random explore karo, warna kabhi naya raasta nahi milega
 *
 * ## Sabse zaroori — experience replay
 *
 * DQN ka asli trick: transitions ko **buffer** me rakho aur random batch
 * par seekho. Isse consecutive frames ka correlation tootta hai (warna
 * network bhool jaata hai).
 */
(function (root) {
  'use strict';
  var neural = (typeof module !== 'undefined' && module.exports)
    ? require('./neural.js') : root.GFNeural;

  // ── TABULAR Q ────────────────────────────────────────────────────
  function TabularQ(nStates, nActions, o) {
    o = o || {};
    this.nS = nStates; this.nA = nActions;
    this.alpha = o.alpha === undefined ? 0.1 : o.alpha;
    this.gamma = o.gamma === undefined ? 0.95 : o.gamma;
    this.epsilon = o.epsilon === undefined ? 0.1 : o.epsilon;
    this.Q = [];
    for (var s = 0; s < nStates; s++) this.Q.push(new Array(nActions).fill(0));
    var rnd = neural.makeRng(o.seed || 7);
    this._rnd = rnd;
  }

  TabularQ.prototype.act = function (s) {
    if (this._rnd() < this.epsilon) return Math.floor(this._rnd() * this.nA);
    return this.bestAction(s);
  };

  TabularQ.prototype.bestAction = function (s) {
    var row = this.Q[s], best = 0;
    for (var a = 1; a < this.nA; a++) if (row[a] > row[best]) best = a;
    return best;
  };

  TabularQ.prototype.learn = function (s, a, r, s2, done) {
    var target = r + (done ? 0 : this.gamma * Math.max.apply(null, this.Q[s2]));
    this.Q[s][a] += this.alpha * (target - this.Q[s][a]);
    return target;
  };

  TabularQ.prototype.maxQ = function (s) { return Math.max.apply(null, this.Q[s]); };

  // ── EXPERIENCE REPLAY ────────────────────────────────────────────
  function Replay(cap, seed) {
    this.cap = cap || 5000;
    this.buf = [];
    this._rnd = neural.makeRng(seed || 11);
  }
  Replay.prototype.push = function (t) {
    this.buf.push(t);
    if (this.buf.length > this.cap) this.buf.shift();
  };
  Replay.prototype.sample = function (n) {
    var out = [], len = this.buf.length;
    if (!len) return out;
    for (var i = 0; i < n; i++) out.push(this.buf[Math.floor(this._rnd() * len)]);
    return out;
  };
  Replay.prototype.size = function () { return this.buf.length; };

  // ── NEURAL Q (DQN-lite) ──────────────────────────────────────────
  /**
   * @param {number} nIn    state size
   * @param {number} nAct   actions
   * @param {object} o      {hidden, lr, gamma, epsilon, seed, batch}
   */
  function NeuralQ(nIn, nAct, o) {
    o = o || {};
    this.nA = nAct;
    this.gamma = o.gamma === undefined ? 0.95 : o.gamma;
    this.epsilon = o.epsilon === undefined ? 0.2 : o.epsilon;
    this.epsMin = o.epsMin === undefined ? 0.02 : o.epsMin;
    this.epsDecay = o.epsDecay === undefined ? 0.995 : o.epsDecay;
    this.batch = o.batch || 32;
    var hidden = o.hidden || [32, 32];
    this.net = new neural.Net([nIn].concat(hidden).concat([nAct]),
      { seed: o.seed || 3, lr: o.lr === undefined ? 0.001 : o.lr, act: 'relu', outAct: 'linear' });
    this.replay = new Replay(o.cap || 5000, (o.seed || 3) + 1);
    this._rnd = neural.makeRng((o.seed || 3) + 2);
    this.steps = 0;
    this.losses = [];
  }

  NeuralQ.prototype.act = function (s) {
    if (this._rnd() < this.epsilon) return Math.floor(this._rnd() * this.nA);
    return this.greedy(s);
  };

  NeuralQ.prototype.greedy = function (s) {
    var q = this.net.forward(s), best = 0;
    for (var a = 1; a < q.length; a++) if (q[a] > q[best]) best = a;
    return best;
  };

  NeuralQ.prototype.values = function (s) { return this.net.forward(s); };

  NeuralQ.prototype.remember = function (s, a, r, s2, done) {
    this.replay.push({ s: s, a: a, r: r, s2: s2, done: !!done });
  };

  /**
   * Ek learning step — replay se batch, target = r + γ max Q(s2).
   * Sirf CHUNE hue action ka output train hota hai (baaki same).
   */
  NeuralQ.prototype.replay_step = function () {
    if (this.replay.size() < this.batch) return null;
    var batch = this.replay.sample(this.batch);
    var total = 0;
    for (var i = 0; i < batch.length; i++) {
      var t = batch[i];
      var q2 = this.net.forward(t.s2);
      var target = t.r + (t.done ? 0 : this.gamma * Math.max.apply(null, q2));
      // current q
      var q = this.net.forward(t.s);
      var y = q.slice();
      y[t.a] = target;
      // MSE sirf is action par — baaki ko target hi do (no change)
      var loss = this.net.trainMSE(t.s, y);
      total += loss;
    }
    this.steps++;
    this.epsilon = Math.max(this.epsMin, this.epsilon * this.epsDecay);
    var avg = total / batch.length;
    this.losses.push(avg);
    return avg;
  };

  var api = { TabularQ: TabularQ, NeuralQ: NeuralQ, Replay: Replay };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFRL = api;
})(typeof window !== 'undefined' ? window : globalThis);
