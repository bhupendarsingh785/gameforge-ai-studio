/**
 * features.js — Harris corners + BRIEF descriptor + matching.
 *
 * ## Kami jo thi
 *
 * Mera SLAM **landmark-based** hai — landmark kahan hai woh maine diya.
 * Asli visual SLAM (ORB-SLAM3) **camera se features nikaalta** hai:
 *
 *   1. CORNER DETECT  — image me kaun se point pehchane ja sakte hain
 *   2. DESCRIBE       — har point ka "fingerprint"
 *   3. MATCH          — do frame ke fingerprint milao
 *   4. TRIANGULATE    — match se 3D position nikalo
 *
 * ## Research
 *
 * - **Harris & Stephens 1988** — "A Combined Corner and Edge Detector"
 * - **ORB** (Rublee 2011) — Oriented FAST + Rotated BRIEF
 * - `UZ-SLAMLab/ORB-SLAM3` (9,327★) — ORB use karta hai
 *
 * ## Harris kaise
 *
 * Har pixel par gradient Ix, Iy. Window me:
 *   M = [ΣIx²  ΣIxIy]
 *       [ΣIxIy ΣIy² ]
 *   R = det(M) - k·trace(M)²
 *
 * R bada = corner. Edge par ek eigenvalue bada, dono bade = corner.
 *
 * ## BRIEF kaise
 *
 * Keypoint ke aas paas 256 random jodi (a, b). Har jodi: I(a) < I(b) ?
 * 256 bit = 32 byte fingerprint. **Rotation-invariant nahi** — isliye
 * ORB me orientation add karte hain (yahan nahi).
 */
(function (root) {
  'use strict';

  // ── grayscale ──────────────────────────────────────────────────────
  /** RGBA/RGB array -> grayscale Float32Array */
  function gray(pixels, w, h, channels) {
    channels = channels || 4;
    var out = new Float32Array(w * h);
    for (var i = 0, p = 0; i < w * h; i++, p += channels) {
      out[i] = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
    }
    return out;
  }

  /** Sobel gradients. */
  function gradients(g, w, h) {
    var Ix = new Float32Array(w * h);
    var Iy = new Float32Array(w * h);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        Ix[i] = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1])
              - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1]);
        Iy[i] = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1])
              - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1]);
      }
    }
    return { Ix: Ix, Iy: Iy };
  }

  /**
   * HARRIS CORNER DETECTOR.
   *
   * @param {Array} pixels  RGBA
   * @param {number} w, h
   * @param {object} o {maxCorners, threshold, k, radius, channels}
   * @returns {Array} [{x, y, score}]
   */
  function harris(pixels, w, h, o) {
    o = o || {};
    var maxC = o.maxCorners === undefined ? 200 : o.maxCorners;
    var thresh = o.threshold === undefined ? 1e4 : o.threshold;
    var k = o.k === undefined ? 0.04 : o.k;
    var R = o.radius === undefined ? 3 : o.radius;

    var g = gray(pixels, w, h, o.channels);
    var gr = gradients(g, w, h);
    var Ix = gr.Ix, Iy = gr.Iy;

    // structure tensor — window sum
    var Sxx = new Float32Array(w * h);
    var Syy = new Float32Array(w * h);
    var Sxy = new Float32Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var sxx = 0, syy = 0, sxy = 0;
        for (var dy = -R; dy <= R; dy++) {
          var yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (var dx = -R; dx <= R; dx++) {
            var xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            var i = yy * w + xx;
            sxx += Ix[i] * Ix[i];
            syy += Iy[i] * Iy[i];
            sxy += Ix[i] * Iy[i];
          }
        }
        var i2 = y * w + x;
        Sxx[i2] = sxx; Syy[i2] = syy; Sxy[i2] = sxy;
      }
    }

    // Harris response
    var resp = new Float32Array(w * h);
    for (var i3 = 0; i3 < w * h; i3++) {
      var det = Sxx[i3] * Syy[i3] - Sxy[i3] * Sxy[i3];
      var tr = Sxx[i3] + Syy[i3];
      resp[i3] = det - k * tr * tr;
    }

    // non-max suppression (3x3)
    var cands = [];
    for (var y2 = 1; y2 < h - 1; y2++) {
      for (var x2 = 1; x2 < w - 1; x2++) {
        var i4 = y2 * w + x2;
        var v = resp[i4];
        if (v < thresh) continue;
        var isMax = true;
        for (var dy2 = -1; dy2 <= 1 && isMax; dy2++)
          for (var dx2 = -1; dx2 <= 1; dx2++) {
            if (dx2 === 0 && dy2 === 0) continue;
            if (resp[(y2 + dy2) * w + (x2 + dx2)] > v) { isMax = false; break; }
          }
        if (isMax) cands.push({ x: x2, y: y2, score: v });
      }
    }
    cands.sort(function (a, b) { return b.score - a.score; });
    return cands.slice(0, maxC);
  }

  /**
   * BRIEF descriptor — 256 bit.
   * Fixed seed se 256 jodi — same image par same pattern.
   */
  function makePairs(n, radius, seed) {
    var s = (seed >>> 0) || 1;
    var rnd = function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
    var pairs = [];
    for (var i = 0; i < n; i++) {
      pairs.push([
        Math.round((rnd() * 2 - 1) * radius),
        Math.round((rnd() * 2 - 1) * radius),
        Math.round((rnd() * 2 - 1) * radius),
        Math.round((rnd() * 2 - 1) * radius)
      ]);
    }
    return pairs;
  }

  var DEFAULT_PAIRS = makePairs(256, 11, 12345);

  /** Descriptor nikaalo — Uint8Array(32). */
  function brief(g, w, h, kp, pairs) {
    pairs = pairs || DEFAULT_PAIRS;
    var out = new Uint8Array(32);
    for (var i = 0; i < 256; i++) {
      var p = pairs[i];
      var ax = kp.x + p[0], ay = kp.y + p[1];
      var bx = kp.x + p[2], by = kp.y + p[3];
      if (ax < 0 || ax >= w || ay < 0 || ay >= h ||
          bx < 0 || bx >= w || by < 0 || by >= h) continue;
      if (g[ay * w + ax] < g[by * w + bx]) out[i >> 3] |= (1 << (i & 7));
    }
    return out;
  }

  /** Hamming distance — do descriptor kitne alag. */
  function hamming(a, b) {
    var d = 0;
    for (var i = 0; i < a.length; i++) {
      var v = a[i] ^ b[i];
      // popcount
      v = v - ((v >> 1) & 0x55);
      v = (v & 0x33) + ((v >> 2) & 0x33);
      d += (v + (v >> 4)) & 0x0F;
    }
    return d;
  }

  /**
   * Poora pipeline — detect + describe.
   * @returns {Array} [{x, y, score, desc}]
   */
  function detectAndDescribe(pixels, w, h, o) {
    o = o || {};
    var kps = harris(pixels, w, h, o);
    var g = o.gray || gray(pixels, w, h, o.channels);
    for (var i = 0; i < kps.length; i++) {
      kps[i].desc = brief(g, w, h, kps[i], o.pairs);
    }
    return kps;
  }

  /**
   * MATCH — do frame ke features milao.
   * Brute force + ratio test (Lowe): best match agar second-best se
   * kaafi behtar ho tabhi lo.
   *
   * @returns {Array} [{a, b, dist}]  a = index in fa, b = index in fb
   */
  function match(fa, fb, o) {
    o = o || {};
    var maxDist = o.maxDist === undefined ? 64 : o.maxDist;
    var ratio = o.ratio === undefined ? 0.8 : o.ratio;
    var out = [];
    for (var i = 0; i < fa.length; i++) {
      var best = -1, bestD = 1e9, secondD = 1e9;
      for (var j = 0; j < fb.length; j++) {
        var d = hamming(fa[i].desc, fb[j].desc);
        if (d < bestD) { secondD = bestD; bestD = d; best = j; }
        else if (d < secondD) secondD = d;
      }
      if (best < 0 || bestD > maxDist) continue;
      // ratio test — ambiguous match chhod do
      if (secondD < 1e9 && bestD > ratio * secondD) continue;
      out.push({ a: i, b: best, dist: bestD });
    }
    return out;
  }

  var api = { gray: gray, gradients: gradients, harris: harris,
              brief: brief, hamming: hamming, match: match,
              detectAndDescribe: detectAndDescribe, makePairs: makePairs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFFeatures = api;

})(typeof window !== 'undefined' ? window : this);
