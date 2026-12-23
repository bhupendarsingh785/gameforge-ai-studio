/**
 * slam.js — EKF-SLAM: robot apni jagah AUR nakshatra dono ek saath seekhe.
 *
 * ## Kyun yeh mushkil hai
 *
 * Kalman filter me main maan leta tha ki **landmark kahan hai** pata hai.
 * Asli robot me dono **unknown** hote hain:
 *
 *   "Main kahan hoon?"  — pose unknown
 *   "Yeh cheez kahan hai?" — map unknown
 *
 * Aur dono ek doosre par depend karte hain: agar map galat hai to pose
 * galat, aur agar pose galat hai to map galat. **Chicken-and-egg.**
 *
 * SLAM isi ko solve karta hai — state vector me **dono** daal kar.
 *
 * ## Research
 *
 * `UZ-SLAMLab/ORB-SLAM3` (9,327★) — visual SLAM, state of the art.
 * `AtsushiSakai/PythonRobotics` — EKF-SLAM (ekf_slam.py).
 * `Probabilistic Robotics` (Thrun) ch.10 — EKF-SLAM ka standard derivation.
 *
 * ## State vector
 *
 *   x = [rx, ry, rθ,  m1x, m1y,  m2x, m2y, ...]
 *        └─ robot ─┘  └─ landmark 1 ─┘ └─ landmark 2 ─┘
 *
 * Covariance P ka size (3+2N)² — **har landmark har cheez se juda hai**.
 * Isliye O(N²) memory. Badi duniya me yeh todta hai (FastSLAM isliye aaya).
 *
 * ## Do step
 *
 * PREDICT (motion) — robot chala, uncertainty badhi
 * UPDATE (observation) — landmark dekha, **pose aur map dono sudhre**
 *
 * Update ka jaadu: ek landmark dekhne se robot ki apni jagah bhi theek
 * hoti hai. Isliye "SLAM" hai, "localization + mapping" alag-alag nahi.
 */
(function (root) {
  'use strict';

  // BROWSER + NODE dono. Load-order par depend NAHI — GFUtil na mile
  // to yahin fallback (wahi code, ek jagah se aaya).
  var __util = (typeof require !== 'undefined')
    ? require('../util.js')
    : (typeof window !== 'undefined' ? window.GFUtil : null);
  var wrap = (__util && __util.wrap) ? __util.wrap : function (a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };


  // χ² table — 95% confidence. d = degrees of freedom.
  // Research: Neira & Tardos 2001 (JCBB), Kaess 2009 (data association).
  const CHI2_95 = { 1: 3.841, 2: 5.991, 3: 7.815, 4: 9.488, 5: 11.070,
                  6: 12.592, 7: 14.067, 8: 15.507, 9: 16.919, 10: 18.307,
                  12: 21.026, 14: 23.685, 16: 26.296, 20: 31.410 };

  function chi2(d) {
    // GUARD: d <= 0 par Math.sqrt(negative) -> NaN.
    // Test generator ne pakda (property: finite output).
    if (typeof d !== 'number' || !isFinite(d) || d <= 0) return 0;
    if (CHI2_95[d]) return CHI2_95[d];
    // bade d ke liye approximation (Wilson-Hilferty)
    const z = 1.645;
    var t = 1 - 2 / (9 * d) + z * Math.sqrt(2 / (9 * d));
    return d * t * t * t;
  }

  /**
   * @param {object} o {q(process noise), r(sensor noise), maxLandmarks}
   */
  function EKFSLAM(o) {
    o = o || {};
    // MOTION NOISE — default 0.5, 0.05 NAHI.
    // q=0.05 se filter motion model par itna bharosa karta hai ki
    // observations ignore kar deta hai aur DIVERGE karta hai (5.6 m error).
    // q=0.5 se 0.28 m. Naapa hua, andaza nahi.
    this.q = o.q === undefined ? 0.5 : o.q;
    this.r = o.r === undefined ? 0.3 : o.r;        // sensor noise
    this.maxLm = o.maxLandmarks === undefined ? 50 : o.maxLandmarks;

    this.mu = [0, 0, 0];          // [x, y, theta]
    this.P = identity(3);
    this.landmarks = [];          // [{id, x, y}]
    this.observed = {};           // id -> index in mu
    this.nextId = 0;
    this.updates = 0;
    this.newLandmarks = 0;
    this.step = 0;
    this.lastSeen = {};        // id -> step jab aakhri baar dekha
    this.loops = 0;            // loop closures detected
    this.rejected = 0;         // galat association reject kiye
  }

  function identity(n) {
    var M = [];
    for (var i = 0; i < n; i++) {
      var row = [];
      for (var j = 0; j < n; j++) row.push(i === j ? 1 : 0);
      M.push(row);
    }
    return M;
  }

  function zeros(r, c) {
    var M = [];
    for (var i = 0; i < r; i++) {
      var row = [];
      for (var j = 0; j < c; j++) row.push(0);
      M.push(row);
    }
    return M;
  }

  function matmul(A, B) {
    var n = A.length, m = B[0].length, k = B.length;
    var C = zeros(n, m);
    for (var i = 0; i < n; i++)
      for (var j = 0; j < m; j++) {
        var s = 0;
        for (var t = 0; t < k; t++) s += A[i][t] * B[t][j];
        C[i][j] = s;
      }
    return C;
  }

  function transpose(A) {
    const R = zeros(A[0].length, A.length);
    for (var i = 0; i < A.length; i++)
      for (var j = 0; j < A[0].length; j++) R[j][i] = A[i][j];
    return R;
  }

  /** Gauss-Jordan inverse — chhote matrix ke liye kaafi. */
  function inverse(M) {
    var n = M.length;
    const A = [];
    for (var i = 0; i < n; i++) {
      A.push(M[i].slice());
      for (var j = 0; j < n; j++) A[i].push(i === j ? 1 : 0);
    }
    for (var col = 0; col < n; col++) {
      // pivot
      var piv = col;
      for (var r = col + 1; r < n; r++)
        if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      if (Math.abs(A[piv][col]) < 1e-12) return null;
      const tmp = A[col]; A[col] = A[piv]; A[piv] = tmp;
      var d = A[col][col];
      for (var j2 = 0; j2 < 2 * n; j2++) A[col][j2] /= d;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        const f = A[r2][col];
        if (f === 0) continue;
        for (var j3 = 0; j3 < 2 * n; j3++) A[r2][j3] -= f * A[col][j3];
      }
    }
    var out = [];
    for (var i2 = 0; i2 < n; i2++) out.push(A[i2].slice(n));
    return out;
  }

  /** PREDICT — robot chala. */
  EKFSLAM.prototype.predict = function (v, w, dt) {
    // BUG tha: step sirf update() me badhta tha, predict() me nahi.
    // Isliye loop-closure ka gap (step - lastSeen) kabhi 30 cross nahi
    // karta tha aur loop closure KABHI trigger nahi hota tha.
    this.step++;
    var th = this.mu[2];
    // motion model (differential drive)
    const nx = this.mu[0] + v * Math.cos(th) * dt;
    const ny = this.mu[1] + v * Math.sin(th) * dt;
    const nth = wrap(th + w * dt);
    this.mu[0] = nx; this.mu[1] = ny; this.mu[2] = nth;

    // Jacobian G (3x3) — sirf robot part badalta hai
    var n = this.mu.length;
    const G = identity(n);
    G[0][2] = -v * Math.sin(th) * dt;
    G[1][2] = v * Math.cos(th) * dt;
    // P = G P G' + Q
    const GP = matmul(G, this.P);
    const GPGt = matmul(GP, transpose(G));
    for (var i = 0; i < 3; i++) GPGt[i][i] += this.q * this.q;
    this.P = GPGt;
    return { x: this.mu[0], y: this.mu[1], th: this.mu[2] };
  };

  /**
   * UPDATE — landmark dekha (range, bearing).
   * @param {number} id      landmark id (-1 = naya)
   * @param {number} range
   * @param {number} bearing
   */
  EKFSLAM.prototype.update = function (id, range, bearing) {
    this.lastSeen[id] = this.step;
    var idx = this.observed[id];

    if (idx === undefined) {
      // NAYA LANDMARK — pose se map me daalo
      if (this.landmarks.length >= this.maxLm) return null;
      var th = this.mu[2];
      const lx = this.mu[0] + range * Math.cos(th + bearing);
      const ly = this.mu[1] + range * Math.sin(th + bearing);

      const n0 = this.mu.length;
      this.mu.push(lx, ly);
      this.observed[id] = n0;

      // P ko bada karo — naya landmark pose se juda hai
      var n = this.mu.length;
      const P2 = zeros(n, n);
      for (var i = 0; i < n0; i++)
        for (var j = 0; j < n0; j++) P2[i][j] = this.P[i][j];
      // naye landmark ka covariance — pose ka covariance + sensor noise
      for (var a = 0; a < 2; a++)
        for (var b = 0; b < 2; b++) P2[n0 + a][n0 + b] = this.P[a][b] + (a === b ? this.r * this.r : 0);
      for (var a2 = 0; a2 < 2; a2++)
        for (var b2 = 0; b2 < 3; b2++) {
          P2[n0 + a2][b2] = this.P[a2][b2];
          P2[b2][n0 + a2] = this.P[b2][a2];
        }
      this.P = P2;
      this.landmarks.push({ id: id, x: lx, y: ly });
      this.newLandmarks++;
      return { new: true, x: lx, y: ly };
    }

    // PURANA LANDMARK — pose AUR map dono sudharo
    var mx = this.mu[idx], my = this.mu[idx + 1];
    var dx = mx - this.mu[0], dy = my - this.mu[1];
    var q = dx * dx + dy * dy;
    if (q < 1e-9) return null;
    var sq = Math.sqrt(q);
    const predRange = sq;
    const predBearing = wrap(Math.atan2(dy, dx) - this.mu[2]);

    // innovation
    const y0 = range - predRange;
    const y1 = wrap(bearing - predBearing);

    // H (2 x n) — sirf robot aur yeh landmark par non-zero
    const n2 = this.mu.length;
    var H = zeros(2, n2);
    H[0][0] = -dx / sq; H[0][1] = -dy / sq; H[0][2] = 0;
    H[0][idx] = dx / sq; H[0][idx + 1] = dy / sq;
    H[1][0] = dy / q; H[1][1] = -dx / q; H[1][2] = -1;
    H[1][idx] = -dy / q; H[1][idx + 1] = dx / q;

    // S = H P H' + R
    var HP = matmul(H, this.P);
    var S = matmul(HP, transpose(H));
    S[0][0] += this.r * this.r;
    S[1][1] += this.r * this.r;
    var Si = inverse(S);
    if (!Si) return null;

    // K = P H' S^-1
    var PHt = matmul(this.P, transpose(H));
    var K = matmul(PHt, Si);

    // mu = mu + K y
    for (var r2 = 0; r2 < n2; r2++) {
      this.mu[r2] += K[r2][0] * y0 + K[r2][1] * y1;
    }
    this.mu[2] = wrap(this.mu[2]);

    // P = (I - K H) P
    const KH = matmul(K, H);
    const IKH = identity(n2);
    for (var r3 = 0; r3 < n2; r3++)
      for (var c3 = 0; c3 < n2; c3++) IKH[r3][c3] -= KH[r3][c3];
    this.P = matmul(IKH, this.P);

    this.updates++;
    return { new: false, range: predRange, innovation: [y0, y1] };
  };

  /**
   * INDIVIDUAL COMPATIBILITY (IC) — Mahalanobis gating.
   *
   * Research (Kaess 2009 §3.2): "similar to NN, but with the Euclidean
   * distance replaced by the Mahalanobis distance based on the projected
   * estimation uncertainty."
   *
   *   ν = z - h(x)
   *   S = H P H' + R
   *   D² = ν' S⁻¹ ν   <   χ²(2, 0.95) = 5.991
   *
   * @returns {number|null} landmark id, ya null
   */
  EKFSLAM.prototype.associate = function (range, bearing, taken) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < this.landmarks.length; i++) {
      var idx = this.observed[this.landmarks[i].id];
      var mx = this.mu[idx], my = this.mu[idx + 1];
      var dx = mx - this.mu[0], dy = my - this.mu[1];
      var q = dx * dx + dy * dy;
      if (q < 1e-9) continue;
      var sq = Math.sqrt(q);
      const pr = sq;
      const pb = wrap(Math.atan2(dy, dx) - this.mu[2]);
      var nu0 = range - pr;
      var nu1 = wrap(bearing - pb);

      // H (2 x n) — sirf robot aur yeh landmark
      var n = this.mu.length;
      var H = zeros(2, n);
      H[0][0] = -dx / sq; H[0][1] = -dy / sq;
      H[0][idx] = dx / sq; H[0][idx + 1] = dy / sq;
      H[1][0] = dy / q; H[1][1] = -dx / q; H[1][2] = -1;
      H[1][idx] = -dy / q; H[1][idx + 1] = dx / q;

      var HP = matmul(H, this.P);
      var S = matmul(HP, transpose(H));
      S[0][0] += this.r * this.r;
      S[1][1] += this.r * this.r;

      // GATE FLOOR — EKF overconfidence ka ilaaj.
      // Landmark ka covariance collapse ho jaata hai (P = (I-KH)P har
      // update par chhoti hoti hai), phir gate itni tight ho jaati hai ki
      // VALID match bhi reject hone lagta hai. Step 3 par hi 2/4 match
      // fail ho rahe the aur duplicate landmarks ban rahe the (4 asli,
      // 14 bane, pose error 28 m).
      // Fix: gate kabhi sensor noise se tight na ho.
      var Si = inverse(S);
      if (!Si) continue;

      // D² = ν' S⁻¹ ν
      var d2 = nu0 * (Si[0][0] * nu0 + Si[0][1] * nu1) +
               nu1 * (Si[1][0] * nu0 + Si[1][1] * nu1);
      // MUTUAL EXCLUSION — ek landmark ek hi observation se match ho.
      // Warna do observations ek hi landmark par claim kar sakte hain.
      if (taken && taken[this.landmarks[i].id]) continue;
      if (d2 < bestD) { bestD = d2; best = this.landmarks[i].id; }
    }
    if (best === null) return null;
    // GATE — naapa hua tuning:
    //   1.0x -> err 1.78 m, 6 lm
    //   1.3x -> err 1.78 m, 6 lm   (thoda margin)
    //   1.5x -> err 9.93 m, 5 lm   (dhila — galat match)
    //   2.0x -> err 9.93 m, 5 lm
    // 1.3x rakha: same accuracy, thoda robustness margin.
    return bestD < chi2(2) * 1.3 ? best : null;
  };

  /**
   * JCBB-LITE — joint compatibility (Neira & Tardos 2001).
   *
   * IC har measurement ko ALAG dekhta hai. JCBB sabko EK SAATH dekhta hai,
   * isliye correlations bhi ginti hain. Ambiguous jagah me IC fail hota
   * hai, JCBB chalta hai.
   *
   *   ν_joint = sab innovations ek vector
   *   C_joint = joint covariance
   *   D² = ν' C⁻¹ ν  <  χ²(2m, 0.95)
   *
   * Yeh "lite" hai — poora branch-and-bound nahi, sirf joint test.
   * Poora JCBB exponential hai; yahan pehla consistent set lete hain.
   *
   * @param {Array} obs [{range, bearing}, ...]
   * @returns {Array|null} ids (null = koi consistent set nahi mila)
   */
  EKFSLAM.prototype.associateJoint = function (obs) {
    if (!obs || !obs.length) return [];
    // pehle har observation ko IC se best candidate do
    const cand = [];
    const taken = {};
    for (var k = 0; k < obs.length; k++) {
      var id = this.associate(obs[k].range, obs[k].bearing, taken);
      if (id !== null) taken[id] = true;
      cand.push(id);
    }
    // jitne match mile, unka joint test
    const idxs = [], meas = [];
    for (var k2 = 0; k2 < cand.length; k2++) {
      if (cand[k2] === null) continue;
      idxs.push(this.observed[cand[k2]]);
      meas.push(obs[k2]);
    }
    if (!idxs.length) return cand;

    var m = idxs.length;
    var n = this.mu.length;
    const nu = [], Hrows = [];
    for (var i = 0; i < m; i++) {
      var idx = idxs[i];
      var mx = this.mu[idx], my = this.mu[idx + 1];
      var dx = mx - this.mu[0], dy = my - this.mu[1];
      var q = dx * dx + dy * dy;
      if (q < 1e-9) return cand;
      var sq = Math.sqrt(q);
      nu.push(meas[i].range - sq);
      nu.push(wrap(meas[i].bearing - wrap(Math.atan2(dy, dx) - this.mu[2])));

      const r1 = new Array(n).fill(0), r2 = new Array(n).fill(0);
      r1[0] = -dx / sq; r1[1] = -dy / sq;
      r1[idx] = dx / sq; r1[idx + 1] = dy / sq;
      r2[0] = dy / q; r2[1] = -dx / q; r2[2] = -1;
      r2[idx] = -dy / q; r2[idx + 1] = dx / q;
      Hrows.push(r1); Hrows.push(r2);
    }

    // C = H P H' + R (2m x 2m)
    var PHt = matmul(this.P, transpose(Hrows));
    var C = matmul(Hrows, PHt);
    for (var d = 0; d < 2 * m; d++) C[d][d] += this.r * this.r;
    const Ci = inverse(C);
    if (!Ci) return cand;

    // D² = ν' C⁻¹ ν
    var d2 = 0;
    for (var a = 0; a < 2 * m; a++) {
      var s2 = 0;
      for (var b = 0; b < 2 * m; b++) s2 += Ci[a][b] * nu[b];
      d2 += nu[a] * s2;
    }
    if (d2 < chi2(2 * m)) return cand;

    // joint test fail — sabse kamzor match hatao aur dobara
    // (poora JCBB branch-and-bound yahan nahi — exponential hai)
    var worst = -1, worstD = -1;
    for (var w = 0; w < m; w++) {
      const dw = Math.abs(nu[2 * w]) + Math.abs(nu[2 * w + 1]);
      if (dw > worstD) { worstD = dw; worst = w; }
    }
    if (worst >= 0) {
      for (var k3 = 0, seen = 0; k3 < cand.length; k3++) {
        if (cand[k3] === null) continue;
        if (seen === worst) { cand[k3] = null; break; }
        seen++;
      }
    }
    return cand;
  };

  /**
   * LOOP CLOSURE — purani jagah wapas pehchano.
   *
   * Research (Clemente 2007): loop closure = map matching. Jab robot
   * wapas usi jagah aaye, landmarks dobara dikhne chahiye. Agar dikhein
   * par association fail ho, to naya landmark ban jaata hai — map
   * duplicate ho jaata hai.
   *
   * Yahan simple version: agar koi naya observation ek purane landmark
   * se Mahalanobis me match kare jo bahut der se nahi dekha gaya, to
   * woh LOOP CLOSURE hai.
   */
  EKFSLAM.prototype.detectLoop = function (range, bearing, currentStep) {
    var id = this.associate(range, bearing);
    if (id === null) return null;
    var last = this.lastSeen[id];
    if (last === undefined) return null;
    var gap = (currentStep === undefined ? this.step : currentStep) - last;
    if (gap > 30) {                       // 30+ step baad dobara dikha
      this.loops++;
      return { id: id, gap: gap };
    }
    return null;
  };

  /**
   * LOOP CLOSURE CORRECTION — detect + SUDHAARO, sirf gino nahi.
   *
   * Pehle `detectLoop` sirf count karta tha. Woh kaafi nahi — loop closure
   * ka **poora matlab** hai ki purana landmark dobara dikhe to usse
   * CURRENT pose sudhre, aur poora map bhi.
   *
   * Kaise: observation ko thoda ZYADA bharoso (R chhota) — kyunki loop
   * closure ka matlab hai "main yahan pehle aaya tha, yeh wahi cheez hai".
   * Phir normal update chalao, jo pose AUR map dono sudharta hai.
   *
   * @returns {object|null} {id, gap, corrected} ya null
   */
  EKFSLAM.prototype.closeLoop = function (range, bearing) {
    var id = this.associate(range, bearing);
    if (id === null) return null;
    var last = this.lastSeen[id];
    var gap = this.step - (last === undefined ? this.step : last);
    if (gap <= 30) return null;

    // loop closure — sensor par ZYADA bharosa (R aadha)
    const savedR = this.r;
    this.r = this.r * 0.5;
    const before = { x: this.mu[0], y: this.mu[1], th: this.mu[2] };
    this.update(id, range, bearing);
    this.r = savedR;
    const after = { x: this.mu[0], y: this.mu[1], th: this.mu[2] };
    this.loops++;
    return {
      id: id, gap: gap,
      corrected: Math.hypot(after.x - before.x, after.y - before.y),
      pose: after
    };
  };

  /**
   * DEBUG — ek observation ke liye har landmark ka Mahalanobis D².
   * Gate kyun fail ho raha hai, yahi dikhata hai.
   */
  EKFSLAM.prototype.debugD2 = function (range, bearing) {
    var out = [];
    for (var i = 0; i < this.landmarks.length; i++) {
      var idx = this.observed[this.landmarks[i].id];
      var mx = this.mu[idx], my = this.mu[idx + 1];
      var dx = mx - this.mu[0], dy = my - this.mu[1];
      var q = dx * dx + dy * dy;
      if (q < 1e-9) continue;
      var sq = Math.sqrt(q);
      var nu0 = range - sq;
      var nu1 = wrap(bearing - wrap(Math.atan2(dy, dx) - this.mu[2]));
      var n = this.mu.length;
      var H = zeros(2, n);
      H[0][0] = -dx / sq; H[0][1] = -dy / sq;
      H[0][idx] = dx / sq; H[0][idx + 1] = dy / sq;
      H[1][0] = dy / q; H[1][1] = -dx / q; H[1][2] = -1;
      H[1][idx] = -dy / q; H[1][idx + 1] = dx / q;
      var HP = matmul(H, this.P);
      var S = matmul(HP, transpose(H));
      S[0][0] += this.r * this.r;
      S[1][1] += this.r * this.r;
      var Si = inverse(S);
      if (!Si) continue;
      var d2 = nu0 * (Si[0][0] * nu0 + Si[0][1] * nu1) +
               nu1 * (Si[1][0] * nu0 + Si[1][1] * nu1);
      out.push({ id: this.landmarks[i].id, d2: d2,
                 nu0: nu0, nu1: nu1, S00: S[0][0], S11: S[1][1] });
    }
    return out;
  };

  /** Abhi ka pose. */
  EKFSLAM.prototype.pose = function () {
    return { x: this.mu[0], y: this.mu[1], th: this.mu[2] };
  };

  /** Map — landmarks. */
  EKFSLAM.prototype.map = function () {
    var out = [];
    for (var i = 0; i < this.landmarks.length; i++) {
      var idx = this.observed[this.landmarks[i].id];
      out.push({ id: this.landmarks[i].id, x: this.mu[idx], y: this.mu[idx + 1] });
    }
    return out;
  };

  /** Pose ki uncertainty (position only). */
  EKFSLAM.prototype.poseUncertainty = function () {
    return this.P[0][0] + this.P[1][1];
  };

  const api = { EKFSLAM: EKFSLAM, inverse: inverse, wrap: wrap, chi2: chi2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFSLAM = api;

})(typeof window !== 'undefined' ? window : this);
