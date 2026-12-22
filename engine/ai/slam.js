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

  function wrap(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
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
    var R = zeros(A[0].length, A.length);
    for (var i = 0; i < A.length; i++)
      for (var j = 0; j < A[0].length; j++) R[j][i] = A[i][j];
    return R;
  }

  /** Gauss-Jordan inverse — chhote matrix ke liye kaafi. */
  function inverse(M) {
    var n = M.length;
    var A = [];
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
      var tmp = A[col]; A[col] = A[piv]; A[piv] = tmp;
      var d = A[col][col];
      for (var j2 = 0; j2 < 2 * n; j2++) A[col][j2] /= d;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var f = A[r2][col];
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
    var th = this.mu[2];
    // motion model (differential drive)
    var nx = this.mu[0] + v * Math.cos(th) * dt;
    var ny = this.mu[1] + v * Math.sin(th) * dt;
    var nth = wrap(th + w * dt);
    this.mu[0] = nx; this.mu[1] = ny; this.mu[2] = nth;

    // Jacobian G (3x3) — sirf robot part badalta hai
    var n = this.mu.length;
    var G = identity(n);
    G[0][2] = -v * Math.sin(th) * dt;
    G[1][2] = v * Math.cos(th) * dt;
    // P = G P G' + Q
    var GP = matmul(G, this.P);
    var GPGt = matmul(GP, transpose(G));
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
    var idx = this.observed[id];

    if (idx === undefined) {
      // NAYA LANDMARK — pose se map me daalo
      if (this.landmarks.length >= this.maxLm) return null;
      var th = this.mu[2];
      var lx = this.mu[0] + range * Math.cos(th + bearing);
      var ly = this.mu[1] + range * Math.sin(th + bearing);

      var n0 = this.mu.length;
      this.mu.push(lx, ly);
      this.observed[id] = n0;

      // P ko bada karo — naya landmark pose se juda hai
      var n = this.mu.length;
      var P2 = zeros(n, n);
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
    var predRange = sq;
    var predBearing = wrap(Math.atan2(dy, dx) - this.mu[2]);

    // innovation
    var y0 = range - predRange;
    var y1 = wrap(bearing - predBearing);

    // H (2 x n) — sirf robot aur yeh landmark par non-zero
    var n2 = this.mu.length;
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
    var KH = matmul(K, H);
    var IKH = identity(n2);
    for (var r3 = 0; r3 < n2; r3++)
      for (var c3 = 0; c3 < n2; c3++) IKH[r3][c3] -= KH[r3][c3];
    this.P = matmul(IKH, this.P);
    this.updates++;
    return { new: false, range: predRange, innovation: [y0, y1] };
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

  var api = { EKFSLAM: EKFSLAM, inverse: inverse, wrap: wrap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFSLAM = api;

})(typeof window !== 'undefined' ? window : this);
