/**
 * triangulate.js — 2D matches se 3D points (essential matrix + DLT).
 *
 * ## Kami jo thi
 *
 * Mera visual features hai (Harris+BRIEF) par woh sirf **2D match** deta
 * hai. SLAM ko **3D** chahiye — "yeh point camera se kitna door hai".
 * Bina depth ke map nahi banta.
 *
 * ## Research
 *
 * - **Longuet-Higgins 1981** — 8-point essential matrix
 * - **Hartley & Zisserman**, "Multiple View Geometry" ch.9 (epipolar),
 *   ch.12 (structure computation)
 * - **Nister 2004** — 5-point algorithm (kam points se)
 *
 * ## Teen step
 *
 * 1. **ESSENTIAL MATRIX** — do view ke 2D matches se camera ki relative
 *    rotation+translation. `x2ᵀ E x1 = 0` (epipolar constraint).
 *
 * 2. **POSE RECOVERY** — E ko SVD se todo: `E = [t]× R`. 4 solutions
 *    milte hain; chequerboard test se sahi chuno (points saamne hon).
 *
 * 3. **TRIANGULATE** — har match ke liye 3D point. DLT:
 *    `x × (P X) = 0` — 4 equation, SVD se solve.
 *
 * ## Kyun E se, F se nahi
 *
 * Fundamental matrix `F` calibrated nahi hota. Essential `E` calibrated
 * hota hai — normalized coordinates me. Isliye `E` se R,t nikal sakte hain.
 */
(function (root) {
  'use strict';

  // ── SVD (Jacobi) — chhote matrix ke liye ──────────────────────────
  /**
   * Jacobi eigenvalue iteration se symmetric matrix ke eigen.
   * SVD ke liye AᵀA ke eigen nikaalte hain.
   */
  function jacobiEigen(A, iter) {
    iter = iter || 100;
    var n = A.length;
    var a = A.map(function (r) { return r.slice(); });
    var V = [];
    for (var i = 0; i < n; i++) {
      V.push(new Array(n).fill(0));
      V[i][i] = 1;
    }
    for (var sweep = 0; sweep < iter; sweep++) {
      var off = 0;
      for (var p = 0; p < n; p++)
        for (var q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
      if (off < 1e-20) break;
      for (var p2 = 0; p2 < n; p2++) {
        for (var q2 = p2 + 1; q2 < n; q2++) {
          if (Math.abs(a[p2][q2]) < 1e-18) continue;
          var theta = (a[q2][q2] - a[p2][p2]) / (2 * a[p2][q2]);
          var t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          var c = 1 / Math.sqrt(t * t + 1), s = t * c;
          for (var k = 0; k < n; k++) {
            var akp = a[k][p2], akq = a[k][q2];
            a[k][p2] = c * akp - s * akq;
            a[k][q2] = s * akp + c * akq;
          }
          for (var k2 = 0; k2 < n; k2++) {
            var apk = a[p2][k2], aqk = a[q2][k2];
            a[p2][k2] = c * apk - s * aqk;
            a[q2][k2] = s * apk + c * aqk;
          }
          for (var k3 = 0; k3 < n; k3++) {
            var vkp = V[k3][p2], vkq = V[k3][q2];
            V[k3][p2] = c * vkp - s * vkq;
            V[k3][q2] = s * vkp + c * vkq;
          }
        }
      }
    }
    var vals = [];
    for (var d = 0; d < n; d++) vals.push(a[d][d]);
    return { values: vals, vectors: V };
  }

  /**
   * SVD ke k-tiye singular VECTOR ko nikalo.
   *
   * BUG tha: `sv.V[k]` likha ja raha tha — par V[r][c] me `c` singular
   * vector index hai, `r` nahi. Isliye galat vector milta tha aur
   * triangulation galat 3D deta tha.
   */
  function singularVector(V, k) {
    return V.map(function (row) { return row[k]; });
  }

  /** SVD via AᵀA ke eigen — A = U S Vᵀ */
  function svd(A) {
    var m = A.length, n = A[0].length;
    // AᵀA (n x n)
    var AtA = [];
    for (var i = 0; i < n; i++) {
      var row = new Array(n).fill(0);
      for (var j = 0; j < n; j++) {
        var s = 0;
        for (var k = 0; k < m; k++) s += A[k][i] * A[k][j];
        row[j] = s;
      }
      AtA.push(row);
    }
    var e = jacobiEigen(AtA);
    // sort desc
    var idx = e.values.map(function (v, i) { return i; })
                       .sort(function (a, b) { return e.values[b] - e.values[a]; });
    var S = idx.map(function (i) { return Math.sqrt(Math.max(0, e.values[i])); });
    var V = [];
    for (var r = 0; r < n; r++) V.push(idx.map(function (i) { return e.vectors[r][i]; }));
    // U = A V S^-1
    var U = [];
    for (var r2 = 0; r2 < m; r2++) {
      var urow = new Array(n).fill(0);
      for (var c = 0; c < n; c++) {
        if (S[c] < 1e-12) continue;
        var s2 = 0;
        for (var k2 = 0; k2 < n; k2++) s2 += A[r2][k2] * V[k2][c];
        urow[c] = s2 / S[c];
      }
      U.push(urow);
    }
    return { U: U, S: S, V: V };
  }

  // ── NORMALIZE coordinates ─────────────────────────────────────────
  /**
   * Hartley normalization — centroid 0, avg distance √2.
   * Bina iske DLT numerically unstable hota hai.
   */
  function normalize(pts) {
    var n = pts.length;
    if (!n) return { pts: [], T: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
    var cx = 0, cy = 0;
    for (var i = 0; i < n; i++) { cx += pts[i][0]; cy += pts[i][1]; }
    cx /= n; cy /= n;
    var d = 0;
    for (var j = 0; j < n; j++) d += Math.hypot(pts[j][0] - cx, pts[j][1] - cy);
    d /= n;
    var s = d > 1e-12 ? Math.SQRT2 / d : 1;
    var T = [[s, 0, -s * cx], [0, s, -s * cy], [0, 0, 1]];
    var out = pts.map(function (p) {
      return [s * (p[0] - cx), s * (p[1] - cy)];
    });
    return { pts: out, T: T };
  }

  // ── ESSENTIAL MATRIX (8-point) ────────────────────────────────────
  /**
   * @param {Array} p1, p2  matched normalized 2D points [[x,y], ...]
   * @returns {Array} 3x3 essential matrix
   */
  function essential8(p1, p2) {
    // 8 point se kam par E reliable nahi — null do
    if (!p1 || !p2 || p1.length < 8 || p2.length < 8) return null;
    var n1 = normalize(p1), n2 = normalize(p2);
    var A = [];
    for (var i = 0; i < n1.pts.length; i++) {
      var x1 = n1.pts[i][0], y1 = n1.pts[i][1];
      var x2 = n2.pts[i][0], y2 = n2.pts[i][1];
      A.push([x2 * x1, x2 * y1, x2, y2 * x1, y2 * y1, y2, x1, y1, 1]);
    }
    // null space = smallest singular vector
    var sv = svd(A);
    var vLast = singularVector(sv.V, 8);
    var E = [[vLast[0], vLast[1], vLast[2]],
             [vLast[3], vLast[4], vLast[5]],
             [vLast[6], vLast[7], vLast[8]]];

    // enforce rank 2 (essential matrix ki property)
    var sv2 = svd(E);
    var s = sv2.S;
    var sm = (s[0] + s[1]) / 2;
    var U = sv2.U, V = sv2.V;
    // E = U diag(sm, sm, 0) V'
    var E2 = [];
    for (var r = 0; r < 3; r++) {
      var row = [0, 0, 0];
      for (var c = 0; c < 3; c++) {
        row[c] = U[r][0] * sm * V[c][0] + U[r][1] * sm * V[c][1];
      }
      E2.push(row);
    }
    // denormalize: E = T2' E T1
    var T1 = n1.T, T2 = n2.T;
    var ET1 = mul33(E2, T1);
    var T2t = transpose3(T2);
    return mul33(T2t, ET1);
  }

  function mul33(A, B) {
    var C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (var i = 0; i < 3; i++)
      for (var j = 0; j < 3; j++) {
        var s = 0;
        for (var k = 0; k < 3; k++) s += A[i][k] * B[k][j];
        C[i][j] = s;
      }
    return C;
  }

  function transpose3(A) {
    return [[A[0][0], A[1][0], A[2][0]],
            [A[0][1], A[1][1], A[2][1]],
            [A[0][2], A[1][2], A[2][2]]];
  }

  /**
   * E se pose (R, t) nikalo — 4 solution me se sahi chuno.
   * @returns {{R, t, inliers}}
   */
  function poseFromEssential(E, p1, p2) {
    if (!E || !p1 || !p1.length) return null;
    // enforce rank 2 + equal singular values
    var sv = svd(E);
    var U = sv.U, V = sv.V;
    var sm = (sv.S[0] + sv.S[1]) / 2;
    var E2 = [];
    for (var r = 0; r < 3; r++) {
      var row = [0, 0, 0];
      for (var c = 0; c < 3; c++)
        row[c] = U[r][0] * sm * V[c][0] + U[r][1] * sm * V[c][1];
      E2.push(row);
    }
    var sv2 = svd(E2);
    var U2 = sv2.U, V2 = sv2.V;
    // W = [[0,-1,0],[1,0,0],[0,0,1]]
    var W = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
    var R1 = mul33(mul33(U2, W), transpose3(V2));
    var R2 = mul33(mul33(U2, transpose3(W)), transpose3(V2));
    // t = last column of U
    var t = [U2[0][2], U2[1][2], U2[2][2]];

    // 4 candidates
    var cands = [
      { R: R1, t: t }, { R: R1, t: t.map(function (v) { return -v; }) },
      { R: R2, t: t }, { R: R2, t: t.map(function (v) { return -v; }) }
    ];

    var best = null, bestCount = -1;
    for (var i = 0; i < cands.length; i++) {
      var cnt = 0;
      for (var j = 0; j < p1.length; j++) {
        var X = triangulatePoint(cands[i].R, cands[i].t, p1[j], p2[j]);
        if (X && X[2] > 0) cnt++;     // saamne hai?
      }
      if (cnt > bestCount) { bestCount = cnt; best = cands[i]; }
    }
    best.inliers = bestCount;
    return best;
  }

  /**
   * TRIANGULATE — ek 3D point, do view se. DLT.
   *
   * P1 = [I|0], P2 = [R|t]
   * x × (P X) = 0  -> 2 equation per view
   */
  function triangulatePoint(R, t, p1, p2) {
    var P1 = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
    var P2 = [[R[0][0], R[0][1], R[0][2], t[0]],
              [R[1][0], R[1][1], R[1][2], t[1]],
              [R[2][0], R[2][1], R[2][2], t[2]]];
    var A = [];
    var x1 = p1[0], y1 = p1[1], x2 = p2[0], y2 = p2[1];
    A.push([x1 * P1[2][0] - P1[0][0], x1 * P1[2][1] - P1[0][1],
            x1 * P1[2][2] - P1[0][2], x1 * P1[2][3] - P1[0][3]]);
    A.push([y1 * P1[2][0] - P1[1][0], y1 * P1[2][1] - P1[1][1],
            y1 * P1[2][2] - P1[1][2], y1 * P1[2][3] - P1[1][3]]);
    A.push([x2 * P2[2][0] - P2[0][0], x2 * P2[2][1] - P2[0][1],
            x2 * P2[2][2] - P2[0][2], x2 * P2[2][3] - P2[0][3]]);
    A.push([y2 * P2[2][0] - P2[1][0], y2 * P2[2][1] - P2[1][1],
            y2 * P2[2][2] - P2[1][2], y2 * P2[2][3] - P2[1][3]]);

    var sv = svd(A);
    var v = singularVector(sv.V, 3);
    if (!v || Math.abs(v[3]) < 1e-12) return null;
    var X = [v[0] / v[3], v[1] / v[3], v[2] / v[3]];
    // degenerate — sab zero ya infinite
    if (!X.every(isFinite)) return null;
    if (Math.hypot(X[0], X[1], X[2]) < 1e-9) return null;
    return X;
  }

  /** Sab points triangulate. */
  function triangulateAll(R, t, p1, p2) {
    var out = [];
    for (var i = 0; i < p1.length; i++) {
      out.push(triangulatePoint(R, t, p1[i], p2[i]));
    }
    return out;
  }

  var api = { svd: svd, singularVector: singularVector,
              normalize: normalize, essential8: essential8,
              poseFromEssential: poseFromEssential,
              triangulatePoint: triangulatePoint,
              triangulateAll: triangulateAll };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFTriangulate = api;

})(typeof window !== 'undefined' ? window : this);
