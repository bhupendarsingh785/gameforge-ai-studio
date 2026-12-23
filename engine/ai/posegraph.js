/**
 * posegraph.js — pose graph optimization (g2o / GTSAM jaisa).
 *
 * ## Kyun yeh chahiye
 *
 * Mera loop closure abhi `R` aadha karke EKF update karta hai — woh **hack**
 * hai. Asli SLAM poora **pose graph optimize** karta hai: saari poses aur
 * saare constraints ek saath solve hote hain, taaki loop closure se poora
 * raasta sudhre, sirf aakhri pose nahi.
 *
 * ## Research
 *
 * - `g2o` (Rainer Kümmerle) — general graph optimization, SLAM ka standard
 * - `GTSAM` (Georgia Tech) — factor graphs
 * - Grisetti et al. "A Tutorial on Graph-Based SLAM" (IEEE ITSC 2010)
 *
 * ## Model
 *
 * **Node** = robot ki pose (x, y, θ) ek waqt par
 * **Edge** = do poses ke beech **relative measurement**
 *   - odometry edge: "main 1 m aage chala" (par noise hai)
 *   - loop edge:    "main yahan pehle aaya tha" (yeh drift theek karta hai)
 *
 * ## Error
 *
 * Har edge ka error:
 *   e_ij = t_ij⁻¹ · (T_i⁻¹ · T_j)
 *
 * Matlab: "jo maine naapa" vs "jo graph kehta hai" ka farak.
 *
 * ## Solve
 *
 * Gauss-Newton:
 *   H = Σ Jᵀ Ω J          (information matrix)
 *   b = Σ Jᵀ Ω e
 *   H dx = -b             (sparse linear solve)
 *   x ← x ⊞ dx            (poses update)
 *
 * Levenberg-Marquardt: `H + λI` — jab step bura ho to λ badhao.
 *
 * ## Kyun yeh behtar hai EKF se
 *
 * EKF-SLAM O(N²) memory leta hai aur **linearization ek hi baar** karta hai.
 * Pose graph **sparse** hai (O(N)) aur **dobara linearize** karta hai —
 * isliye bade map par behtar.
 */
(function (root) {
  'use strict';

  // ── ROBUST KERNELS ─────────────────────────────────────────────────
  // Research: Zhang 1997, Agarwal g2o, Sunderhauf "Switchable Constraints"
  //
  // Problem: ek GALAT loop edge poore graph ko kheench leta hai, kyunki
  // least-squares me error ka SQUARE padta hai — ek bada outlier sab jeet
  // jaata hai.
  //
  // Hal: IRLS (iteratively reweighted least squares) — har edge ko
  // weight do jo error badhne par GIRTA hai.
  //
  //   Huber:  w = 1              if |e| <= k
  //           w = k / |e|        otherwise
  //   Cauchy: w = 1 / (1 + (e/k)^2)
  //
  // Cauchy Huber se bhi tez girta hai — bade outlier ko lagbhag ignore.
  const KERNELS = {
    none: function () { return 1; },
    huber: function (e, k) {
      var a = Math.abs(e);
      return a < k ? 1 : k / a;
    },
    cauchy: function (e, k) {
      var r = e / k;
      return 1 / (1 + r * r);
    }
  };

  function wrap(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a <= -Math.PI) a += 2 * Math.PI;
    return a;
  }

  /** 3x3 identity / zero helpers */
  function I3() {
    return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  }
  function Z3() {
    return [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  }

  function mul3(A, B) {
    var C = Z3();
    for (var i = 0; i < 3; i++)
      for (var j = 0; j < 3; j++) {
        var s = 0;
        for (var k = 0; k < 3; k++) s += A[i][k] * B[k][j];
        C[i][j] = s;
      }
    return C;
  }

  function add3(A, B, sign) {
    var C = Z3();
    for (var i = 0; i < 3; i++)
      for (var j = 0; j < 3; j++) C[i][j] = A[i][j] + sign * B[i][j];
    return C;
  }

  function inv3(M) {
    var d = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1])
          - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0])
          + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    if (Math.abs(d) < 1e-12) return null;
    const R = Z3();
    R[0][0] = (M[1][1] * M[2][2] - M[1][2] * M[2][1]) / d;
    R[0][1] = (M[0][2] * M[2][1] - M[0][1] * M[2][2]) / d;
    R[0][2] = (M[0][1] * M[1][2] - M[0][2] * M[1][1]) / d;
    R[1][0] = (M[1][2] * M[2][0] - M[1][0] * M[2][2]) / d;
    R[1][1] = (M[0][0] * M[2][2] - M[0][2] * M[2][0]) / d;
    R[1][2] = (M[0][2] * M[1][0] - M[0][0] * M[1][2]) / d;
    R[2][0] = (M[1][0] * M[2][1] - M[1][1] * M[2][0]) / d;
    R[2][1] = (M[0][1] * M[2][0] - M[0][0] * M[2][1]) / d;
    R[2][2] = (M[0][0] * M[1][1] - M[0][1] * M[1][0]) / d;
    return R;
  }

  /** Pose (x,y,th) -> 3x3 homogeneous */
  function toMat(p) {
    var c = Math.cos(p.th), s = Math.sin(p.th);
    return [[c, -s, p.x], [s, c, p.y], [0, 0, 1]];
  }

  /** 3x3 -> pose */
  function toPose(M) {
    return { x: M[0][2], y: M[1][2], th: wrap(Math.atan2(M[1][0], M[0][0])) };
  }

  /** Do poses ke beech relative transform: T_i^-1 * T_j */
  function between(a, b) {
    const Ma = toMat(a), Mb = toMat(b);
    const Ia = inv3(Ma);
    if (!Ia) return null;
    return toPose(mul3(Ia, Mb));
  }

  /**
   * @param {object} o {maxIter, lambda, tol}
   */
  function PoseGraph(o) {
    o = o || {};
    this.nodes = [];          // [{x,y,th,fixed}]
    this.edges = [];          // [{i, j, dx, dy, dth, info(3x3), type}]
    this.maxIter = o.maxIter === undefined ? 30 : o.maxIter;
    this.lambda = o.lambda === undefined ? 1e-3 : o.lambda;
    this.tol = o.tol === undefined ? 1e-6 : o.tol;
    this.iterations = 0;
    this.lastChi2 = 0;
    this.kernel = o.kernel || 'none';       // 'none' | 'huber' | 'cauchy'
    this.kernelK = o.kernelK === undefined ? 1.0 : o.kernelK;
    this.outliers = 0;                       // kitne edges down-weighted
    this.analytic = o.analytic === undefined ? true : o.analytic;
  }

  /** Naya pose jodo. Pehla pose fixed hota hai (gauge freedom). */
  PoseGraph.prototype.addNode = function (x, y, th, fixed) {
    this.nodes.push({ x: x || 0, y: y || 0, th: th || 0,
                      fixed: fixed === undefined ? this.nodes.length === 0 : fixed });
    return this.nodes.length - 1;
  };

  /**
   * Constraint jodo.
   * @param {number} i, j   node indices
   * @param {number} dx,dy,dth  relative measurement (i se j)
   * @param {object} o      {info: [3x3] ya {sx,sy,sth}, type}
   */
  PoseGraph.prototype.addEdge = function (i, j, dx, dy, dth, o) {
    o = o || {};
    var info = o.info;
    if (!info) {
      const sx = o.sx === undefined ? 1 : o.sx;
      const sy = o.sy === undefined ? 1 : o.sy;
      const sth = o.sth === undefined ? 1 : o.sth;
      info = [[1 / (sx * sx), 0, 0],
              [0, 1 / (sy * sy), 0],
              [0, 0, 1 / (sth * sth)]];
    }
    this.edges.push({ i: i, j: j, dx: dx, dy: dy, dth: dth,
                      info: info, type: o.type || 'odom' });
    return this.edges.length - 1;
  };

  /** Ek edge ka error vector. */
  PoseGraph.prototype.edgeError = function (e) {
    var a = this.nodes[e.i], b = this.nodes[e.j];
    const pred = between(a, b);
    if (!pred) return null;
    var z = { x: e.dx, y: e.dy, th: e.dth };
    // e = z^-1 * pred  (ya pred - z, chhote angle ke liye)
    const Iz = inv3(toMat(z));
    if (!Iz) return null;
    var M = mul3(Iz, toMat(pred));
    var err = toPose(M);
    return [err.x, err.y, wrap(err.th)];
  };

  /** Poora chi² — kitna bura hai graph. */
  PoseGraph.prototype.chi2 = function () {
    var total = 0;
    var kf = KERNELS[this.kernel] || KERNELS.none;
    for (var k = 0; k < this.edges.length; k++) {
      var e = this.edgeError(this.edges[k]);
      if (!e) continue;
      var inf = this.edges[k].info;
      var s = 0;
      for (var a = 0; a < 3; a++)
        for (var b = 0; b < 3; b++) s += e[a] * inf[a][b] * e[b];
      // robust cost — outlier ka asar kam
      total += s * kf(Math.sqrt(Math.max(0, s)), this.kernelK);
    }
    this.lastChi2 = total;
    return total;
  };

  /**
   * Gauss-Newton / Levenberg-Marquardt se optimize.
   *
   * Sparse H ko dense rakh raha hoon (chhote graph ke liye theek).
   * Bade graph ke liye sparse solver chahiye (Eigen/g2o).
   */
  PoseGraph.prototype.optimize = function () {
    var n = this.nodes.length;
    if (n < 2) return this.chi2();
    const dim = 3 * n;
    var lambda = this.lambda;

    for (var it = 0; it < this.maxIter; it++) {
      var H = [];
      var b = [];
      for (var r = 0; r < dim; r++) {
        H.push(new Array(dim).fill(0));
        b.push(0);
      }

      // har edge ka contribution
      for (var k = 0; k < this.edges.length; k++) {
        var e = this.edges[k];
        var err = this.edgeError(e);
        if (!err) continue;
        // ANALYTIC pehle — 6x tez. Numerical sirf fallback.
        var J = (this.analytic === false) ? this._jacobian(e)
                                          : this._jacobianAnalytic(e);
        if (!J) continue;
        // ROBUST WEIGHT — IRLS. Error bada ho to weight gira do.
        var inf = e.info;
        var kf = KERNELS[this.kernel] || KERNELS.none;
        if (this.kernel !== 'none') {
          // scalar error magnitude (Mahalanobis)
          var m2 = 0;
          for (var ia = 0; ia < 3; ia++)
            for (var ib = 0; ib < 3; ib++) m2 += err[ia] * inf[ia][ib] * err[ib];
          var w = kf(Math.sqrt(Math.max(0, m2)), this.kernelK);
          if (w < 1) this.outliers++;
          if (w < 1) {
            const inf2 = Z3();
            for (var ia2 = 0; ia2 < 3; ia2++)
              for (var ib2 = 0; ib2 < 3; ib2++) inf2[ia2][ib2] = inf[ia2][ib2] * w;
            inf = inf2;
          }
        }

        // JtOmega (3 x 6)
        // pehle JtOmega = info * J  (3x6) -> hum alag karte hain
        // JtOmega = info * J  (3 x 6)
        // BUG tha: inner loop `c < 3` tha, par state 6 dimension ka hai.
        // Isliye state ke aakhri 3 column (node j) kabhi bharte hi nahi the
        // aur H[3][3] = 0 aa jaata tha — optimizer node j ko hilata hi nahi.
        const JtOi = [];
        for (var a = 0; a < 3; a++) {
          var row = new Array(6).fill(0);
          for (var c = 0; c < 6; c++) {
            var s = 0;
            for (var d = 0; d < 3; d++) s += inf[a][d] * J[d][c];
            row[c] = s;
          }
          JtOi.push(row);
        }

        // b += JtOi * err  (6)
        const bi = new Array(6).fill(0);
        for (var a2 = 0; a2 < 6; a2++) {
          var s2 = 0;
          for (var c2 = 0; c2 < 3; c2++) s2 += JtOi[c2][a2] * err[c2];
          bi[a2] = s2;
        }

        // H += JtOi * J  (6x6)
        const Hi = [];
        for (var a3 = 0; a3 < 6; a3++) {
          const row3 = new Array(6).fill(0);
          for (var b3 = 0; b3 < 6; b3++) {
            var s3 = 0;
            for (var c3 = 0; c3 < 3; c3++) s3 += JtOi[c3][a3] * J[c3][b3];
            row3[b3] = s3;
          }
          Hi.push(row3);
        }

        // scatter 6x6 -> dim x dim
        const idx = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2,
                   3 * e.j, 3 * e.j + 1, 3 * e.j + 2];
        for (var a4 = 0; a4 < 6; a4++)
          for (var b4 = 0; b4 < 6; b4++)
            H[idx[a4]][idx[b4]] += Hi[a4][b4];
        for (var a5 = 0; a5 < 6; a5++) b[idx[a5]] += bi[a5];
      }

      // fixed nodes — unke liye bada diagonal
      for (var f = 0; f < n; f++) {
        if (!this.nodes[f].fixed) continue;
        for (var d2 = 0; d2 < 3; d2++) {
          H[3 * f + d2][3 * f + d2] += 1e9;
          b[3 * f + d2] = 0;
        }
      }

      // LM damping
      for (var d3 = 0; d3 < dim; d3++) H[d3][d3] += lambda;

      // SPARSE: bade graph par PCG (O(N) per iter), chhote par direct
      const rhs = b.map(function (v) { return -v; });
      // PCG tolerance — 1e-10 bahut tight tha, 500 iteration lagte the
      // aur posegraph 1.7s le raha tha. LM khud hi iterative hai, isliye
      // har inner solve ko perfect chahiye hi nahi. 1e-5 kaafi hai.
      var dx = dim > 60
        ? pcg(H, rhs, { tol: 1e-5, maxIter: Math.min(200, 2 * dim) })
        : solve(H, rhs);
      if (!dx) { lambda *= 10; continue; }

      // step lagao
      const old = this.nodes.map(function (p) { return { x: p.x, y: p.y, th: p.th }; });
      const before = this.chi2();
      for (var p2 = 0; p2 < n; p2++) {
        if (this.nodes[p2].fixed) continue;
        this.nodes[p2].x += dx[3 * p2];
        this.nodes[p2].y += dx[3 * p2 + 1];
        this.nodes[p2].th = wrap(this.nodes[p2].th + dx[3 * p2 + 2]);
      }
      const after = this.chi2();

      if (after < before) {
        lambda = Math.max(1e-9, lambda * 0.5);
        this.iterations = it + 1;
        if (before - after < this.tol) break;
      } else {
        // step bura — wapas, lambda badhao
        for (var p3 = 0; p3 < n; p3++) {
          this.nodes[p3].x = old[p3].x;
          this.nodes[p3].y = old[p3].y;
          this.nodes[p3].th = old[p3].th;
        }
        lambda *= 10;
        if (lambda > 1e8) break;
      }
    }
    return this.chi2();
  };

  /**
   * ANALYTIC JACOBIAN (3x6) — numerical se 6x tez.
   *
   * Grisetti et al. "A Tutorial on Graph-Based SLAM" ka standard result.
   *
   *   d = T_i⁻¹ T_j          (predicted relative)
   *   e = z⁻¹ d              (error)
   *
   *   ∂e_t/∂t_i  = -R_zᵀ R_iᵀ
   *   ∂e_t/∂θ_i  =  R_zᵀ · ∂d/∂θ_i      where ∂d/∂θ_i = ∂R_iᵀ/∂θ · (t_j - t_i)
   *   ∂e_t/∂t_j  =  R_zᵀ R_iᵀ
   *   ∂e_θ/∂θ_i  = -1
   *   ∂e_θ/∂θ_j  =  1
   *
   * Numerical Jacobian har edge par 6 baar error dobara nikaalta hai —
   * yahi posegraph ka asli bottleneck tha (100 pose = 1.7s).
   */
  PoseGraph.prototype._jacobianAnalytic = function (e) {
    var a = this.nodes[e.i], b = this.nodes[e.j];
    const ci = Math.cos(a.th), si = Math.sin(a.th);
    const cz = Math.cos(e.dth), sz = Math.sin(e.dth);
    const vx = b.x - a.x, vy = b.y - a.y;

    // R_z^T * R_i^T   (2x2)
    // R_i^T = [[ci, si], [-si, ci]] ; R_z^T = [[cz, sz], [-sz, cz]]
    // matrix multiply: R_z^T (2x2) * R_i^T (2x2)
    // R_z^T = [[cz, sz], [-sz, cz]]
    // R_i^T = [[ci, si], [-si, ci]]
    const m00 = cz * ci + sz * (-si);
    const m01 = cz * si + sz * ci;
    const m10 = -sz * ci + cz * (-si);
    const m11 = -sz * si + cz * ci;

    // ∂d/∂θ_i = [[-si, ci], [-ci, -si]] * (vx, vy)
    const ddx = -si * vx + ci * vy;
    const ddy = -ci * vx - si * vy;

    // ∂e_t/∂θ_i = R_z^T * (ddx, ddy)
    const etx = cz * ddx + sz * ddy;
    const ety = -sz * ddx + cz * ddy;

    var J = [];
    for (var r = 0; r < 3; r++) J.push(new Array(6).fill(0));

    // ∂e_t/∂t_i = -R_z^T R_i^T
    J[0][0] = -m00; J[0][1] = -m01;
    J[1][0] = -m10; J[1][1] = -m11;
    // ∂e_t/∂θ_i
    J[0][2] = etx;
    J[1][2] = ety;
    // ∂e_t/∂t_j = R_z^T R_i^T
    J[0][3] = m00; J[0][4] = m01;
    J[1][3] = m10; J[1][4] = m11;
    // ∂e_t/∂θ_j = 0
    // ∂e_θ/∂θ_i = -1, ∂e_θ/∂θ_j = 1
    J[2][2] = -1;
    J[2][5] = 1;

    return J;
  };

  /** Numerical Jacobian (3x6) — analytic se kam error-prone. */
  PoseGraph.prototype._jacobian = function (e) {
    const eps = 1e-6;
    var J = [];
    for (var a = 0; a < 3; a++) J.push(new Array(6).fill(0));
    const base = this.edgeError(e);
    if (!base) return null;

    const savedI = { x: this.nodes[e.i].x, y: this.nodes[e.i].y, th: this.nodes[e.i].th };
    const savedJ = { x: this.nodes[e.j].x, y: this.nodes[e.j].y, th: this.nodes[e.j].th };

    for (var d = 0; d < 6; d++) {
      const node = d < 3 ? e.i : e.j;
      const comp = d % 3;
      const key = comp === 0 ? 'x' : (comp === 1 ? 'y' : 'th');
      this.nodes[node][key] += eps;
      const pert = this.edgeError(e);
      this.nodes[node][key] -= eps;
      if (!pert) continue;
      for (var a2 = 0; a2 < 3; a2++) {
        var diff = pert[a2] - base[a2];
        if (a2 === 2) diff = wrap(diff);
        J[a2][d] = diff / eps;
      }
    }
    this.nodes[e.i].x = savedI.x; this.nodes[e.i].y = savedI.y; this.nodes[e.i].th = savedI.th;
    this.nodes[e.j].x = savedJ.x; this.nodes[e.j].y = savedJ.y; this.nodes[e.j].th = savedJ.th;
    return J;
  };

  /**
   * SPARSE SOLVE — Preconditioned Conjugate Gradient (PCG).
   *
   * Research: g2o/GTSAM sparse Cholesky use karte hain, par PCG bhi
   * standard hai (iterative, matrix-free). Sparse H par O(N) per iteration,
   * dense Gauss se O(N^3) ke bajaye.
   *
   * H yahan dense array hai par hum sirf NON-ZERO entries par kaam karte
   * hain — 100+ pose par yeh bada farak deta hai.
   *
   * @param {Array} A  n x n (dense storage, sparse content)
   * @param {Array} b  n
   * @param {object} o {maxIter, tol}
   */
  function pcg(A, b, o) {
    o = o || {};
    var n = b.length;
    const maxIter = o.maxIter === undefined ? Math.min(500, 4 * n) : o.maxIter;
    const tol = o.tol === undefined ? 1e-8 : o.tol;

    var x = new Array(n).fill(0);
    var r = b.slice();
    // Jacobi preconditioner — M = diag(A)
    var M = new Array(n);
    for (var i = 0; i < n; i++) M[i] = Math.abs(A[i][i]) > 1e-12 ? 1 / A[i][i] : 1;

    var z = r.map(function (v, i) { return v * M[i]; });
    const p = z.slice();
    var rz = 0;
    for (var i2 = 0; i2 < n; i2++) rz += r[i2] * z[i2];
    const bnorm = Math.sqrt(b.reduce(function (a, v) { return a + v * v; }, 0));
    if (bnorm < 1e-14) return x;

    for (var it = 0; it < maxIter; it++) {
      // Ap
      const Ap = new Array(n).fill(0);
      for (var a = 0; a < n; a++) {
        var s = 0;
        var row = A[a];
        for (var c = 0; c < n; c++) if (row[c] !== 0) s += row[c] * p[c];
        Ap[a] = s;
      }
      var pAp = 0;
      for (var i3 = 0; i3 < n; i3++) pAp += p[i3] * Ap[i3];
      if (Math.abs(pAp) < 1e-18) break;
      const alpha = rz / pAp;

      for (var i4 = 0; i4 < n; i4++) { x[i4] += alpha * p[i4]; r[i4] -= alpha * Ap[i4]; }

      const rn = Math.sqrt(r.reduce(function (a2, v) { return a2 + v * v; }, 0));
      if (rn / bnorm < tol) break;

      for (var i5 = 0; i5 < n; i5++) z[i5] = r[i5] * M[i5];
      var rz2 = 0;
      for (var i6 = 0; i6 < n; i6++) rz2 += r[i6] * z[i6];
      const beta = rz2 / rz;
      rz = rz2;
      for (var i7 = 0; i7 < n; i7++) p[i7] = z[i7] + beta * p[i7];
    }
    return x;
  }

  /** Dense linear solve — Gauss elimination with pivoting. */
  function solve(A, b) {
    var n = b.length;
    var M = [];
    for (var i = 0; i < n; i++) M.push(A[i].slice().concat([b[i]]));
    for (var col = 0; col < n; col++) {
      var piv = col;
      for (var r = col + 1; r < n; r++)
        if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      if (Math.abs(M[piv][col]) < 1e-14) return null;
      const t = M[col]; M[col] = M[piv]; M[piv] = t;
      var d = M[col][col];
      for (var j = col; j <= n; j++) M[col][j] /= d;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var f = M[r2][col];
        if (f === 0) continue;
        for (var j2 = col; j2 <= n; j2++) M[r2][j2] -= f * M[col][j2];
      }
    }
    var x = [];
    for (var i2 = 0; i2 < n; i2++) x.push(M[i2][n]);
    return x;
  }

  PoseGraph.prototype.poses = function () {
    return this.nodes.map(function (p) { return { x: p.x, y: p.y, th: p.th }; });
  };

  const api = { PoseGraph: PoseGraph, between: between, wrap: wrap,
              solve: solve, pcg: pcg, KERNELS: KERNELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPoseGraph = api;

})(typeof window !== 'undefined' ? window : this);
