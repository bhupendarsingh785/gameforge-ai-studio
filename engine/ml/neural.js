/**
 * neural.js — Multi-layer perceptron, scratch se. Zero dependency.
 *
 * ## Kyun
 *
 * Spec §3: "Machine Learning Evaluation, Deep Learning Experiments,
 * Reinforcement Learning, Model Benchmarking." Abhi tak system me **koi
 * asli ML nahi** tha — sab haath se likhe rules the. Yeh asli seekhne
 * wala hissa hai.
 *
 * ## Kya hai
 *
 * - **Forward:** z = Wx + b, a = activation(z)
 * - **Backward:** chain rule se gradient
 * - **Adam optimizer:** adaptive learning rate (Kingma & Ba 2015)
 * - **He init:** ReLU ke liye sahi variance (He et al. 2015)
 * - **Cross-entropy + MSE** loss
 *
 * ## Research
 *
 * - **Rumelhart, Hinton, Williams 1986** — backpropagation
 * - **Kingma & Ba 2015** — Adam optimizer
 * - **He et al. 2015** — Delving Deep into Rectifiers (He init)
 * - **Glorot & Bengio 2010** — Understanding the difficulty of training
 *
 * ## Kyun scratch se
 *
 * TensorFlow/PyTorch nahi hain. Aur ek asli NN likhne se **samajh** aati
 * hai — gradient kahan se aata hai, kyun blow up hota hai. Library se
 * sirf API yaad rehti hai.
 */
(function (root) {
  'use strict';

  // ── RNG — deterministic (seeded) ─────────────────────────────────
  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  /** Box-Muller — normal distribution (He init ke liye). */
  function gauss(rnd) {
    const u = 1 - rnd(), v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // ── ACTIVATIONS ──────────────────────────────────────────────────
  const ACT = {
    relu: { f: function (z) { return z > 0 ? z : 0; },
            d: function (z) { return z > 0 ? 1 : 0; } },
    // Leaky ReLU — "dying ReLU" se bachata hai (Maas et al. 2013)
    leaky: { f: function (z) { return z > 0 ? z : 0.01 * z; },
             d: function (z) { return z > 0 ? 1 : 0.01; } },
    // ELU — smooth, negative side me bhi gradient (Clevert et al. 2015)
    elu: { f: function (z) { return z > 0 ? z : Math.exp(Math.min(z, 0)) - 1; },
           d: function (z) { return z > 0 ? 1 : Math.exp(Math.min(z, 0)); } },
    // GELU — transformer ka default (Hendrycks & Gimpel 2016)
    gelu: { f: function (z) { return 0.5 * z * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z * z * z))); },
            d: function (z) { var t = Math.tanh(0.7978845608 * (z + 0.044715 * z * z * z));
                              return 0.5 * (1 + t) + 0.5 * z * (1 - t * t) * 0.7978845608 * (1 + 3 * 0.044715 * z * z); } },
    tanh: { f: function (z) { return Math.tanh(z); },
            d: function (z) { var t = Math.tanh(z); return 1 - t * t; } },
    sigmoid: { f: function (z) { return 1 / (1 + Math.exp(-z)); },
               d: function (z) { var s = 1 / (1 + Math.exp(-z)); return s * (1 - s); } },
    linear: { f: function (z) { return z; }, d: function () { return 1; } }
  };

  /** Softmax — classification ke liye (numerically stable). */
  function softmax(z) {
    var m = -Infinity;
    for (var i = 0; i < z.length; i++) if (z[i] > m) m = z[i];
    var e = new Array(z.length), sum = 0;
    for (var j = 0; j < z.length; j++) { e[j] = Math.exp(z[j] - m); sum += e[j]; }
    for (var k = 0; k < e.length; k++) e[k] /= sum;
    return e;
  }

  // ── LAYER ────────────────────────────────────────────────────────
  function Layer(nIn, nOut, actName, rnd) {
    this.nIn = nIn;
    this.nOut = nOut;
    this.act = ACT[actName] || ACT.relu;
    this.actName = actName || 'relu';

    // He init (ReLU) / Xavier (tanh, sigmoid)
    const scale = (this.actName === 'relu')
      ? Math.sqrt(2 / nIn)
      : Math.sqrt(1 / nIn);

    this.W = [];        // [nOut][nIn]
    this.b = new Array(nOut).fill(0);
    for (var o = 0; o < nOut; o++) {
      var row = new Array(nIn);
      for (var i = 0; i < nIn; i++) row[i] = gauss(rnd) * scale;
      this.W.push(row);
    }

    // Adam state
    this.mW = this.W.map(function (r) { return r.map(function () { return 0; }); });
    this.vW = this.W.map(function (r) { return r.map(function () { return 0; }); });
    this.mb = new Array(nOut).fill(0);
    this.vb = new Array(nOut).fill(0);
  }

  /** Forward — z aur a dono yaad rakho (backward ke liye). */
  Layer.prototype.forward = function (x) {
    var z = new Array(this.nOut), a = new Array(this.nOut);
    for (var o = 0; o < this.nOut; o++) {
      var s = this.b[o], row = this.W[o];
      for (var i = 0; i < this.nIn; i++) s += row[i] * x[i];
      z[o] = s;
      a[o] = this.act.f(s);
    }
    this._x = x;
    this._z = z;
    this._a = a;
    return a;
  };

  /** Backward — dL/da mile, dL/dz nikalo, phir dW, db, dx. */
  Layer.prototype.backward = function (dA) {
    var dZ = new Array(this.nOut);
    for (var o = 0; o < this.nOut; o++) dZ[o] = dA[o] * this.act.d(this._z[o]);

    const dX = new Array(this.nIn).fill(0);
    for (var o2 = 0; o2 < this.nOut; o2++) {
      var g = dZ[o2];
      var row = this.W[o2];
      for (var i = 0; i < this.nIn; i++) {
        dX[i] += row[i] * g;
        row[i] -= 0;                     // placeholder — update Adam me
      }
    }
    this._dZ = dZ;
    this._dX = dX;
    return dX;
  };

  /** Adam step — dZ se W aur b update. */
  Layer.prototype.step = function (lr, t, beta1, beta2, eps) {
    var dZ = this._dZ, x = this._x;
    for (var o = 0; o < this.nOut; o++) {
      var g = dZ[o];
      // b
      this.mb[o] = beta1 * this.mb[o] + (1 - beta1) * g;
      this.vb[o] = beta2 * this.vb[o] + (1 - beta2) * g * g;
      const mbh = this.mb[o] / (1 - Math.pow(beta1, t));
      const vbh = this.vb[o] / (1 - Math.pow(beta2, t));
      this.b[o] -= lr * mbh / (Math.sqrt(vbh) + eps);
      // W
      var row = this.W[o], mw = this.mW[o], vw = this.vW[o];
      for (var i = 0; i < this.nIn; i++) {
        const gw = g * x[i];
        mw[i] = beta1 * mw[i] + (1 - beta1) * gw;
        vw[i] = beta2 * vw[i] + (1 - beta2) * gw * gw;
        const mwh = mw[i] / (1 - Math.pow(beta1, t));
        const vwh = vw[i] / (1 - Math.pow(beta2, t));
        row[i] -= lr * mwh / (Math.sqrt(vwh) + eps);
      }
    }
  };

  // ── NETWORK ──────────────────────────────────────────────────────
  /**
   * @param {number[]} sizes  [in, hidden..., out]
   * @param {object} o  {seed, act, outAct, lr}
   */
  function Net(sizes, o) {
    o = o || {};
    const rnd = makeRng(o.seed === undefined ? 42 : o.seed);
    this.layers = [];
    this.actName = o.act || 'relu';
    this.lr = o.lr === undefined ? 0.01 : o.lr;
    this.beta1 = 0.9; this.beta2 = 0.999; this.eps = 1e-8;
    this.t = 0;
    for (var i = 0; i < sizes.length - 1; i++) {
      const isLast = i === sizes.length - 2;
      const act = isLast ? (o.outAct || 'linear') : this.actName;
      this.layers.push(new Layer(sizes[i], sizes[i + 1], act, rnd));
    }
    this.lossHistory = [];
  }

  Net.prototype.forward = function (x) {
    var a = x;
    for (var i = 0; i < this.layers.length; i++) a = this.layers[i].forward(a);
    return a;
  };

  Net.prototype.predict = function (x) { return this.forward(x); };

  /** MSE loss + backward. */
  Net.prototype.trainMSE = function (x, y) {
    var out = this.forward(x);
    var n = out.length;
    var loss = 0, dA = new Array(n);
    for (var i = 0; i < n; i++) {
      var e = out[i] - y[i];
      loss += e * e;
      dA[i] = 2 * e / n;
    }
    loss /= n;
    this._backprop(dA);
    this.lossHistory.push(loss);
    return loss;
  };

  /** Softmax + cross-entropy (classification). */
  Net.prototype.trainCE = function (x, yIdx) {
    var out = this.forward(x);
    var p = softmax(out);
    var loss = -Math.log(Math.max(p[yIdx], 1e-12));
    var dA = p.slice();
    dA[yIdx] -= 1;                       // softmax+CE ka gradient
    this._backprop(dA);
    this.lossHistory.push(loss);
    return loss;
  };

  /**
   * POLICY GRADIENT — dL/dOutput seedha do (MSE hack ke bina).
   *
   * BUG tha: PPO me `trainMSE` ko fake target dekar policy gradient
   * nikala ja raha tha. Woh kaam nahi karta — MSE ka gradient
   * 2(out-target)/n hota hai, jo policy gradient nahi hai.
   * Isliye PPO ka maxX 1.0 tha (random se bhi kharab).
   *
   * @param {number[]} x      input
   * @param {number[]} dOut   dL/d(output) — seedha gradient
   */
  Net.prototype.trainGrad = function (x, dOut) {
    this.forward(x);                 // activations cache karo
    this._backprop(dOut);
    return 0;
  };

  Net.prototype._backprop = function (dA) {
    this.t++;
    var d = dA;
    for (var i = this.layers.length - 1; i >= 0; i--) {
      d = this.layers[i].backward(d);
      this.layers[i].step(this.lr, this.t, this.beta1, this.beta2, this.eps);
    }
  };

  /** Accuracy — classification. */
  Net.prototype.accuracy = function (X, y) {
    var ok = 0;
    for (var i = 0; i < X.length; i++) {
      var p = this.forward(X[i]);
      var best = 0;
      for (var j = 1; j < p.length; j++) if (p[j] > p[best]) best = j;
      if (best === y[i]) ok++;
    }
    return ok / X.length;
  };

  /** Weights ko ek flat array me — save/load ke liye. */
  Net.prototype.toJSON = function () {
    return {
      sizes: [this.layers[0].nIn].concat(this.layers.map(function (l) { return l.nOut; })),
      act: this.actName,
      lr: this.lr,
      W: this.layers.map(function (l) { return l.W; }),
      b: this.layers.map(function (l) { return l.b; })
    };
  };

  Net.fromJSON = function (j) {
    var n = new Net(j.sizes, { act: j.act, lr: j.lr });
    for (var i = 0; i < n.layers.length; i++) {
      n.layers[i].W = j.W[i].map(function (r) { return r.slice(); });
      n.layers[i].b = j.b[i].slice();
    }
    return n;
  };

  const api = { Net: Net, Layer: Layer, ACT: ACT, softmax: softmax, makeRng: makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFNeural = api;
})(typeof window !== 'undefined' ? window : globalThis);
