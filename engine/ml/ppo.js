/**
 * ppo.js — Proximal Policy Optimization (Schulman et al. 2017).
 *
 * ## Kyun PPO
 *
 * Q-learning **value-based** hai — pehle Q(s,a) seekhta hai, phir action
 * chunta hai. PPO **policy-based** hai — seedha "is state me yeh action
 * lo" seekhta hai. Continuous control me behtar, aur zyada stable.
 *
 * ## Kaise
 *
 * 1. **Actor** — policy π(a|s), softmax over actions
 * 2. **Critic** — value V(s), baseline ke liye
 * 3. **Advantage** — A = GAE(γ,λ), "is action se expected se kitna behtar"
 * 4. **Clipped objective** — ratio r = π_new/π_old, clip(r, 1-ε, 1+ε)
 *
 *   L = min( r·A,  clip(r, 1-ε, 1+ε)·A )
 *
 * Clip kyun: ek update me policy bahut door na jaye. Isse training
 * stable rehti hai — yahi PPO ka poora point hai.
 *
 * ## Research
 *
 * - Schulman et al. 2017 — "Proximal Policy Optimization Algorithms"
 * - Schulman et al. 2016 — GAE (Generalized Advantage Estimation)
 * - Williams 1992 — REINFORCE (original policy gradient)
 */
'use strict';
const neural = require('./neural.js');

/**
 * @param {number} nIn   state size
 * @param {number} nAct  actions
 * @param {object} o     {hidden, lr, gamma, lambda, clip, seed}
 */
function PPO(nIn, nAct, o) {
  o = o || {};
  this.nA = nAct;
  this.gamma = o.gamma === undefined ? 0.99 : o.gamma;
  this.lambda = o.lambda === undefined ? 0.95 : o.lambda;
  this.clip = o.clip === undefined ? 0.2 : o.clip;
  this.entropyCoef = o.entropyCoef === undefined ? 0.01 : o.entropyCoef;
  const h = o.hidden || [32, 32];

  // actor — policy (softmax over actions)
  this.actor = new neural.Net([nIn].concat(h).concat([nAct]),
    { seed: o.seed || 21, lr: o.lr === undefined ? 0.002 : o.lr, act: o.act || 'tanh', outAct: 'linear' });
  // critic — value baseline
  this.critic = new neural.Net([nIn].concat(h).concat([1]),
    { seed: (o.seed || 21) + 1, lr: o.lr === undefined ? 0.002 : o.lr, act: o.act || 'tanh', outAct: 'linear' });

  this._rnd = neural.makeRng((o.seed || 21) + 2);
  this.traj = [];             // {s, a, r, logp, v}
  this.steps = 0;
  this.losses = [];
  this.entropy = 0;
}

/** Policy — action probabilities. */
PPO.prototype.probs = function (s) {
  return neural.softmax(this.actor.forward(s));
};

/** Action sample karo (exploration built-in — policy se). */
PPO.prototype.act = function (s) {
  var p = this.probs(s);
  var r = this._rnd(), acc = 0;
  for (var a = 0; a < p.length; a++) { acc += p[a]; if (r <= acc) return a; }
  return p.length - 1;
};

/** Greedy — evaluation ke liye. */
PPO.prototype.greedy = function (s) {
  var p = this.probs(s), best = 0;
  for (var a = 1; a < p.length; a++) if (p[a] > p[best]) best = a;
  return best;
};

/** Transition yaad rakho (on-policy — trajectory). */
PPO.prototype.remember = function (s, a, r, s2, done) {
  var p = this.probs(s);
  const v = this.critic.forward(s)[0];
  this.traj.push({ s: s, a: a, r: r, s2: s2, done: !!done,
                   logp: Math.log(Math.max(p[a], 1e-12)), v: v });
};

/**
 * GAE — advantage estimate.
 *   δ_t = r_t + γ V(s_{t+1}) − V(s_t)
 *   A_t = δ_t + γλ δ_{t+1} + (γλ)² δ_{t+2} + ...
 */
PPO.prototype._gae = function () {
  var adv = new Array(this.traj.length).fill(0);
  var last = 0;
  for (var t = this.traj.length - 1; t >= 0; t--) {
    var tr = this.traj[t];
    const vNext = tr.done ? 0 : this.critic.forward(tr.s2)[0];
    const delta = tr.r + this.gamma * vNext - tr.v;
    last = delta + this.gamma * this.lambda * (tr.done ? 0 : last);
    adv[t] = last;
  }
  return adv;
};

/**
 * Update — trajectory par PPO clipped objective.
 * @param {number} epochs  kitni baar same data par (default 4)
 */
PPO.prototype.update = function (epochs) {
  if (this.traj.length < 8) return null;
  epochs = epochs || 4;
  var adv = this._gae();
  // normalize advantage (variance kam karo)
  const mean = adv.reduce(function (a, b) { return a + b; }, 0) / adv.length;
  const std = Math.sqrt(adv.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / adv.length) + 1e-8;
  for (var i = 0; i < adv.length; i++) adv[i] = (adv[i] - mean) / std;

  var totalLoss = 0, totalEnt = 0, n = 0;

  for (var ep = 0; ep < epochs; ep++) {
    for (var t = 0; t < this.traj.length; t++) {
      var tr = this.traj[t];
      var p = this.probs(tr.s);
      const logpNew = Math.log(Math.max(p[tr.a], 1e-12));
      const ratio = Math.exp(logpNew - tr.logp);
      var A = adv[t];

      // clipped surrogate: min(r*A, clip(r)*A)
      const unclipped = ratio * A;
      const clipped = Math.max(1 - this.clip, Math.min(1 + this.clip, ratio)) * A;
      const surrogate = Math.min(unclipped, clipped);

      // policy gradient — agar clipped ne rok diya to gradient 0
      const useRatio = (unclipped <= clipped) ? ratio : 0;
      const dLogit = new Array(this.nA).fill(0);
      for (var a = 0; a < this.nA; a++) {
        const onehot = (a === tr.a) ? 1 : 0;
        dLogit[a] = -useRatio * A * (onehot - p[a]);   // d/dlogit of log π
      }
      // entropy bonus — exploration bachaye rakho
      var ent = 0;
      for (var e = 0; e < this.nA; e++) ent -= p[e] * Math.log(Math.max(p[e], 1e-12));
      for (var e2 = 0; e2 < this.nA; e2++) {
        dLogit[e2] -= this.entropyCoef * (-p[e2] * (Math.log(Math.max(p[e2], 1e-12)) + ent));
      }
      // ACTOR — seedha policy gradient (trainMSE hack NAHI)
      this.actor.trainGrad(tr.s, dLogit);

      // critic — value ko return ki taraf (yeh MSE hai, sahi hai)
      const ret = tr.v + A * std + mean;
      this.critic.trainMSE(tr.s, [ret]);

      totalLoss += -surrogate;
      totalEnt += ent;
      n++;
    }
  }

  const avgLoss = totalLoss / n;
  this.losses.push(avgLoss);
  this.entropy = totalEnt / n;
  this.steps++;
  this.traj = [];              // on-policy — trajectory khatam
  return avgLoss;
};

module.exports = { PPO };
