/**
 * kalman.js — position MAANNA band karo, NAAPO.
 *
 * ## Kami jo thi
 *
 * Mera poora engine maan leta hai ki `body.x`, `body.y` sach hain. Par
 * asli robot me woh **sensor se aate hain** — aur sensor me noise hota hai.
 * GPS 2-5 m galat hota hai. Encoder slip hota hai. IMU drift karta hai.
 *
 * ## Research
 *
 * `AtsushiSakai/PythonRobotics` (31,171★) — Localization module:
 * Extended Kalman Filter, GPS-IMU fusion, particle filter.
 * `Probabilistic Robotics` (Thrun, Burgard, Fox) — standard text.
 *
 * Kalman filter ka core — do step:
 *
 *   PREDICT (motion model):     x = Fx + Bu
 *                               P = F P F' + Q
 *   UPDATE  (sensor aaya):      y = z - Hx            (innovation)
 *                               S = H P H' + R        (innovation cov)
 *                               K = P H' S^-1         (Kalman gain)
 *                               x = x + Ky
 *                               P = (I - KH) P
 *
 * **K ka matlab:** kitna sensor par bharosa karein. R bada (sensor noisy)
 * -> K chhota -> prediction par bharosa. Q bada (motion uncertain) ->
 * K bada -> sensor par bharosa.
 *
 * Yeh "position maanna" se **"position ka andaza lagana, galti ke saath"**
 * tak ka farak hai.
 */
(function (root) {
  'use strict';

  /** 1D Kalman — sabse simple, samajhne ke liye. */
  function Kalman1D(o) {
    o = o || {};
    // BUG: mutation '`===`' -> '`!==`' COMMIT ho gaya tha (killed mutation
    // run ka leftover git add -A se chala gaya). Isse Kalman ka x
    // hamesha undefined ho jaata tha.
    this.x = o.x === undefined ? 0 : o.x;      // state
    this.p = o.p === undefined ? 1 : o.p;      // covariance (uncertainty)
    this.q = o.q === undefined ? 0.01 : o.q;   // process noise
    this.r = o.r === undefined ? 1 : o.r;      // sensor noise
  }

  /** Predict — motion. velocity * dt. */
  Kalman1D.prototype.predict = function (velocity, dt) {
    this.x += velocity * dt;
    this.p += this.q;              // uncertainty badhti hai
    return this.x;
  };

  /** Update — sensor reading aayi. */
  Kalman1D.prototype.update = function (z) {
    // STATE GUARD PEHLE — warna `z` guard `this.x` (jo NaN hai) return
    // kar deta tha aur NaN bahar chala jaata. Fuzz ne pakda.
    if (!isFinite(this.x) || !isFinite(this.p)) {
      this.x = isFinite(this.x) ? this.x : 0;
      this.p = isFinite(this.p) && this.p > 0 ? this.p : 1;
      this.recovered = (this.recovered || 0) + 1;
    }
    // INPUT GUARD — z non-finite aaye to state mat chhedo
    if (!isFinite(z)) { this.rejected = (this.rejected || 0) + 1; return this.x; }
    // q aur r bhi guard karo — non-finite ya negative se p bigadta hai
    if (!isFinite(this.q) || this.q < 0) this.q = 0;
    if (!isFinite(this.r) || this.r <= 0) this.r = 1;
    // p ko finite aur positive rakho — warna gain NaN ho jaata hai
    if (!isFinite(this.p) || this.p <= 0) this.p = 1;
    // K = P / (P + R)
    var k = this.p / (this.p + this.r);
    this.x = this.x + k * (z - this.x);
    this.p = (1 - k) * this.p;
    return this.x;
  };

  /**
   * 2D Kalman — position + velocity, dono axis.
   * State: [x, y, vx, vy]
   */
  function Kalman2D(o) {
    o = o || {};
    this.x = o.x === undefined ? 0 : o.x;
    this.y = o.y === undefined ? 0 : o.y;
    this.vx = o.vx === undefined ? 0 : o.vx;
    this.vy = o.vy === undefined ? 0 : o.vy;
    // 4x4 covariance — diagonal se shuru
    const p0 = o.p === undefined ? 1 : o.p;
    this.P = [
      [p0, 0, 0, 0],
      [0, p0, 0, 0],
      [0, 0, p0, 0],
      [0, 0, 0, p0]
    ];
    this.q = o.q === undefined ? 0.02 : o.q;
    this.r = o.r === undefined ? 1.0 : o.r;
  }

  /** 4x4 matrix multiply */
  function mm(A, B) {
    var C = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (var i = 0; i < 4; i++)
      for (var j = 0; j < 4; j++) {
        var s = 0;
        for (var k = 0; k < 4; k++) s += A[i][k] * B[k][j];
        C[i][j] = s;
      }
    return C;
  }

  /** transpose */
  function mt(A) {
    var C = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (var i = 0; i < 4; i++)
      for (var j = 0; j < 4; j++) C[i][j] = A[j][i];
    return C;
  }

  /**
   * Predict — constant velocity model.
   * F = [[1,0,dt,0],[0,1,0,dt],[0,0,1,0],[0,0,0,1]]
   */
  Kalman2D.prototype.predict = function (dt) {
    var F = [
      [1, 0, dt, 0],
      [0, 1, 0, dt],
      [0, 0, 1, 0],
      [0, 0, 0, 1]
    ];
    // x = Fx
    const nx = F[0][0] * this.x + F[0][2] * this.vx;
    const ny = F[1][1] * this.y + F[1][3] * this.vy;
    const nvx = this.vx;
    const nvy = this.vy;
    this.x = nx; this.y = ny; this.vx = nvx; this.vy = nvy;
    // P = F P F' + Q
    const FP = mm(F, this.P);
    const FPFt = mm(FP, mt(F));
    for (var i = 0; i < 4; i++) FPFt[i][i] += this.q;
    this.P = FPFt;
    return { x: this.x, y: this.y };
  };

  /**
   * Update — sirf position naapi (velocity sensor nahi).
   * H = [[1,0,0,0],[0,1,0,0]]
   */
  Kalman2D.prototype.update = function (zx, zy) {
    // innovation y = z - Hx
    const iy0 = zx - this.x;
    const iy1 = zy - this.y;
    // S = H P H' + R  (2x2)
    const s00 = this.P[0][0] + this.r;
    const s01 = this.P[0][1];
    const s10 = this.P[1][0];
    const s11 = this.P[1][1] + this.r;
    const det = s00 * s11 - s01 * s10;
    if (Math.abs(det) < 1e-12) return { x: this.x, y: this.y };
    const si00 = s11 / det, si01 = -s01 / det;
    const si10 = -s10 / det, si11 = s00 / det;
    // K = P H' S^-1  ->  P H' = first two columns of P (4x2)
    var K = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (var i = 0; i < 4; i++) {
      const ph0 = this.P[i][0];
      const ph1 = this.P[i][1];
      K[i][0] = ph0 * si00 + ph1 * si10;
      K[i][1] = ph0 * si01 + ph1 * si11;
    }
    // x = x + K y
    this.x += K[0][0] * iy0 + K[0][1] * iy1;
    this.y += K[1][0] * iy0 + K[1][1] * iy1;
    this.vx += K[2][0] * iy0 + K[2][1] * iy1;
    this.vy += K[3][0] * iy0 + K[3][1] * iy1;
    // P = (I - K H) P
    const IKH = [
      [1 - K[0][0], -K[0][1], 0, 0],
      [-K[1][0], 1 - K[1][1], 0, 0],
      [-K[2][0], -K[2][1], 1, 0],
      [-K[3][0], -K[3][1], 0, 1]
    ];
    this.P = mm(IKH, this.P);
    return { x: this.x, y: this.y };
  };

  /** Abhi kitni uncertainty hai — trace(P). */
  Kalman2D.prototype.uncertainty = function () {
    return this.P[0][0] + this.P[1][1] + this.P[2][2] + this.P[3][3];
  };

  const api = { Kalman1D: Kalman1D, Kalman2D: Kalman2D };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFKalman = api;

})(typeof window !== 'undefined' ? window : this);
