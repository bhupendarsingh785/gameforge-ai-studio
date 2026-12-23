/**
 * ransac.js — outliers hataao, sahi transform nikalo.
 *
 * ## Kyun
 *
 * Asli photo par 40% match sahi the — matlab **60% galat**. Bina RANSAC ke
 * ek galat match bhi pose ko bigaad deta hai.
 *
 * ## Research
 *
 * - **Fischler & Bolles 1981** — original RANSAC (SIFT ke liye)
 * - **Hartley & Zisserman** ch.4.7 — RANSAC for homography/fundamental
 *
 * ## Kaise
 *
 * 1. Random se **minimal set** (2 match) chuno
 * 2. Usse model fit karo (yahan: scale + translation)
 * 3. Sab matches par test — kitne inlier hain (error < threshold)
 * 4. Sabse zyada inlier wala model rakho
 * 5. Repeat N baar, phir inliers par dobara fit
 *
 * **Adaptive N:** inlier ratio jitna achha, utne kam iteration chahiye:
 *   N = log(1-p) / log(1 - w^s)
 *   p = 0.99 (99% confidence), s = minimal set size, w = inlier ratio
 */
(function (root) {
  'use strict';

  /** Similarity transform — scale + rotation + translation (4 DOF). */
  function fitSimilarity(pairs) {
    // Umeyama-lite: centroid align, phir scale+rotation
    var n = pairs.length;
    if (n < 2) return null;
    var m1x = 0, m1y = 0, m2x = 0, m2y = 0;
    // BUG tha: `i <= n` — pairs[n] undefined hai, isliye
    // "Cannot read properties of undefined (reading 'x1')" aata tha.
    // Off-by-one: `i < n` chahiye.
    for (var i = 0; i < n; i++) {
      m1x += pairs[i].x1; m1y += pairs[i].y1;
      m2x += pairs[i].x2; m2y += pairs[i].y2;
    }
    m1x /= n; m1y /= n; m2x /= n; m2y /= n;

    var sxx = 0, sxy = 0, s2 = 0;
    for (var j = 0; j < n; j++) {
      var ax = pairs[j].x1 - m1x, ay = pairs[j].y1 - m1y;
      var bx = pairs[j].x2 - m2x, by = pairs[j].y2 - m2y;
      sxx += ax * bx + ay * by;      // dot
      sxy += ax * by - ay * bx;      // cross
      s2 += ax * ax + ay * ay;
    }
    if (s2 < 1e-12) return null;
    var a = sxx / s2, b = sxy / s2;
    var scale = Math.hypot(a, b);
    var rot = Math.atan2(b, a);
    // translation
    var tx = m2x - (a * m1x - b * m1y);
    var ty = m2y - (b * m1x + a * m1y);
    return { a: a, b: b, scale: scale, rot: rot, tx: tx, ty: ty };
  }

  /** Model lagao ek point par. */
  function apply(M, x, y) {
    return { x: M.a * x - M.b * y + M.tx, y: M.b * x + M.a * y + M.ty };
  }

  /** Ek point ka error. */
  function pointError(M, p) {
    // GUARD: missing fields -> NaN. Test generator ne pakda.
    if (!M || !p || typeof p.x1 !== 'number' || typeof p.y1 !== 'number' ||
        typeof p.x2 !== 'number' || typeof p.y2 !== 'number') return Infinity;
    var q = apply(M, p.x1, p.y1);
    if (!q || !isFinite(q.x) || !isFinite(q.y)) return Infinity;
    return Math.hypot(q.x - p.x2, q.y - p.y2);
  }

  /**
   * RANSAC.
   * @param {Array} pairs  [{x1,y1,x2,y2}]
   * @param {object} o {threshold, maxIter, confidence, minInliers}
   * @returns {{model, inliers, outlierCount, iterations, inlierRatio}}
   */
  function ransac(pairs, o) {
    o = o || {};
    var thr = o.threshold === undefined ? 5 : o.threshold;
    var maxIter = o.maxIter === undefined ? 500 : o.maxIter;
    var conf = o.confidence === undefined ? 0.99 : o.confidence;
    var minIn = o.minInliers === undefined ? 2 : o.minInliers;

    if (!pairs || pairs.length < 2) {
      return { model: null, inliers: [], outlierCount: pairs ? pairs.length : 0,
               iterations: 0, inlierRatio: 0 };
    }

    var best = null, bestCount = 0, iters = 0;
    var seed = o.seed === undefined ? 12345 : o.seed;
    function rnd() {
      seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17;
      seed ^= seed << 5; seed >>>= 0; return seed / 4294967296;
    }

    var dynamicMax = maxIter;
    for (var it = 0; it < dynamicMax; it++) {
      iters++;
      // minimal set — 2 random
      var i1 = Math.floor(rnd() * pairs.length);
      var i2 = Math.floor(rnd() * pairs.length);
      if (i1 === i2) continue;
      var M = fitSimilarity([pairs[i1], pairs[i2]]);
      if (!M) continue;
      // degenerate — scale 0 ya bahut bada
      if (!isFinite(M.scale) || M.scale < 0.1 || M.scale > 10) continue;

      var inl = [];
      for (var k = 0; k < pairs.length; k++) {
        if (pointError(M, pairs[k]) < thr) inl.push(k);
      }
      if (inl.length > bestCount) {
        bestCount = inl.length;
        best = { model: M, inliers: inl };
        // adaptive iteration count
        var w = bestCount / pairs.length;
        if (w > 0.01 && w < 0.999) {
          var need = Math.log(1 - conf) / Math.log(1 - Math.pow(w, 2));
          if (isFinite(need) && need < dynamicMax) dynamicMax = Math.ceil(need) + 5;
        }
      }
      if (bestCount === pairs.length) break;
    }

    if (!best || bestCount < minIn) {
      return { model: null, inliers: [], outlierCount: pairs.length,
               iterations: iters, inlierRatio: 0 };
    }

    // inliers par dobara fit — zyada accurate
    var refined = fitSimilarity(best.inliers.map(function (i) { return pairs[i]; }));
    var M2 = refined || best.model;
    // refine ke baad inliers dobara gino
    var finalIn = [];
    for (var q = 0; q < pairs.length; q++) {
      if (pointError(M2, pairs[q]) < thr) finalIn.push(q);
    }

    return {
      model: M2,
      inliers: finalIn,
      outlierCount: pairs.length - finalIn.length,
      iterations: iters,
      inlierRatio: finalIn.length / pairs.length
    };
  }

  var api = { ransac: ransac, fitSimilarity: fitSimilarity,
              apply: apply, pointError: pointError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFRansac = api;

})(typeof window !== 'undefined' ? window : this);
