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

    // SPATIAL SPREADING — ORB jaisa.
    // BUG tha: top-N by score lene se corners ek jagah jut jaate the
    // (asli photo par 5 corners y=66 par). ORB grid use karta hai taaki
    // corners poore image me failein — match karna aasan hota hai.
    if (o.spread === false) return cands.slice(0, maxC);

    var cols = Math.max(2, Math.round(Math.sqrt(maxC * w / Math.max(1, h))));
    var rows = Math.max(2, Math.ceil(maxC / cols));
    var cw = w / cols, ch = h / rows;
    var perCell = Math.max(1, Math.ceil(maxC / (cols * rows)));
    var cells = {};
    for (var ci = 0; ci < cands.length; ci++) {
      var cxi = Math.min(cols - 1, Math.floor(cands[ci].x / cw));
      var cyi = Math.min(rows - 1, Math.floor(cands[ci].y / ch));
      var key = cxi + ',' + cyi;
      if (!cells[key]) cells[key] = [];
      if (cells[key].length < perCell) cells[key].push(cands[ci]);
    }
    var out2 = [];
    var keys = Object.keys(cells);
    for (var k2 = 0; k2 < keys.length; k2++) out2 = out2.concat(cells[keys[k2]]);
    out2.sort(function (a, b) { return b.score - a.score; });
    return out2.slice(0, maxC);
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

  /**
   * IC_ANGLE — keypoint ka orientation (ORB / Rublee 2011).
   *
   * BRIEF rotation-invariant NAHI hai. Asli photo par 15% match hi sahi
   * the kyunki crop/resize se pattern ghoom jaata hai.
   *
   * ORB ka hal: intensity centroid se angle nikalo, phir BRIEF pairs ko
   * usi angle se GHUMA do.
   *
   *   m01 = Σ y·I(x,y)     m10 = Σ x·I(x,y)
   *   θ   = atan2(m01, m10)
   *
   * Patch 31x31 (BRIEF radius 11 + margin).
   */
  function icAngle(g, w, h, kp, radius) {
    // GUARD: missing/undefined input -> 0. Test generator ne pakda.
    // NOTE: parameter naam g/w/h/kp hain — pehle maine galti se img/x/y
    // likh diya tha (undefined reference). Test ne pakda.
    if (!g || !kp || typeof kp.x !== 'number' || typeof kp.y !== 'number' ||
        !isFinite(kp.x) || !isFinite(kp.y)) return 0;
    // GUARD: g chhota hai to g[y*w+x] undefined -> NaN.
    // Test generator ne pakda (5 NaN).
    if (typeof w !== 'number' || typeof h !== 'number' || w <= 0 || h <= 0) return 0;
    if (!g.length || g.length < w * h) return 0;
    radius = radius || 15;
    // GUARD: kp.x/kp.y FRACTIONAL ho sakte hain — g[2.7] undefined hota
    // hai -> NaN. Integer coordinates chahiye array indexing ke liye.
    // Test generator ne pakda (1 NaN, fractional kp par).
    var cx = Math.round(kp.x), cy = Math.round(kp.y);
    var m01 = 0, m10 = 0;
    for (var dy = -radius; dy <= radius; dy++) {
      var y = cy + dy;
      if (y < 0 || y >= h) continue;
      for (var dx = -radius; dx <= radius; dx++) {
        var x = cx + dx;
        if (x < 0 || x >= w) continue;
        var I = g[y * w + x];
        if (typeof I !== 'number') continue;
        m10 += dx * I;
        m01 += dy * I;
      }
    }
    return Math.atan2(m01, m10);
  }

  /**
   * Descriptor nikaalo — Uint8Array(32).
   * @param {number} angle  keypoint orientation (rad). Diya to pairs ghoomte hain.
   */
  function brief(g, w, h, kp, pairs, angle) {
    pairs = pairs || DEFAULT_PAIRS;
    var out = new Uint8Array(32);
    var ca = angle ? Math.cos(angle) : 1;
    var sa = angle ? Math.sin(angle) : 0;
    for (var i = 0; i < 256; i++) {
      var p = pairs[i];
      // ROTATE the pair by -angle (descriptor ko canonical direction me laao)
      var p0x = ca * p[0] + sa * p[1], p0y = -sa * p[0] + ca * p[1];
      var p1x = ca * p[2] + sa * p[3], p1y = -sa * p[2] + ca * p[3];
      var ax = Math.round(kp.x + p0x), ay = Math.round(kp.y + p0y);
      var bx = Math.round(kp.x + p1x), by = Math.round(kp.y + p1y);
      if (ax < 0 || ax >= w || ay < 0 || ay >= h ||
          bx < 0 || bx >= w || by < 0 || by >= h) continue;
      if (g[ay * w + ax] < g[by * w + bx]) out[i >> 3] |= (1 << (i & 7));
    }
    return out;
  }

  // ── SCALE PYRAMID ─────────────────────────────────────────────────
  /**
   * Asli photo test se pata chala: 9% scale change par match 46% -> 15%.
   * **BRIEF scale-invariant nahi hai.**
   *
   * ORB ka hal: image pyramid. Har level 1.2x chhota. Har level par
   * corner detect karo, phir original coordinates me wapas laao.
   *
   *   level 0: 1.0x     level 1: 1/1.2    level 2: 1/1.44 ...
   *
   * Descriptor usi level par nikalta hai jahan corner mila — isliye
   * har corner apne **apne scale** par describe hota hai. Isse 9% scale
   * change bhi pakda jaata hai.
   *
   * @param {Uint8Array} pixels RGBA
   * @param {number} w, h
   * @param {number} scale  factor (< 1)
   * @returns {{pixels, w, h}}
   */
  function downscale(pixels, w, h, scale) {
    var nw = Math.max(1, Math.round(w * scale));
    var nh = Math.max(1, Math.round(h * scale));
    var out = new Uint8Array(nw * nh * 4);
    for (var y = 0; y < nh; y++) {
      var sy = Math.min(h - 1, Math.floor(y / scale));
      for (var x = 0; x < nw; x++) {
        var sx = Math.min(w - 1, Math.floor(x / scale));
        var si = (sy * w + sx) * 4;
        var di = (y * nw + x) * 4;
        out[di] = pixels[si]; out[di + 1] = pixels[si + 1];
        out[di + 2] = pixels[si + 2]; out[di + 3] = pixels[si + 3];
      }
    }
    return { pixels: out, w: nw, h: nh };
  }

  /**
   * MULTI-SCALE detect + describe.
   *
   * @param {object} o {levels, scaleFactor, maxCorners, threshold, ...}
   * @returns {Array} keypoints — sab ORIGINAL coordinates me, `octave` ke saath
   */
  function detectMultiScale(pixels, w, h, o) {
    o = o || {};
    var levels = o.levels === undefined ? 4 : o.levels;
    var sf = o.scaleFactor === undefined ? 1.2 : o.scaleFactor;
    var maxC = o.maxCorners === undefined ? 200 : o.maxCorners;
    // har level par proportional corners — bada level zyada
    var out = [];

    var cur = { pixels: pixels, w: w, h: h };
    for (var lv = 0; lv < levels; lv++) {
      if (cur.w < 32 || cur.h < 32) break;
      var perLevel = Math.max(10, Math.round(maxC * (1 / (1 + lv * 0.4))));
      var kps = detectAndDescribe(cur.pixels, cur.w, cur.h, {
        maxCorners: perLevel,
        threshold: o.threshold,
        k: o.k, radius: o.radius, spread: o.spread,
        orientation: o.orientation, channels: 4,
        pairs: o.pairs, patchRadius: o.patchRadius
      });
      // wapas original coordinates me
      var inv = Math.pow(sf, lv);
      for (var i = 0; i < kps.length; i++) {
        kps[i].x *= inv;
        kps[i].y *= inv;
        kps[i].octave = lv;
        kps[i].kpScale = inv;        // is corner ka scale
        out.push(kps[i]);
      }
      cur = downscale(cur.pixels, cur.w, cur.h, 1 / sf);
    }
    // BUG tha: global sort by score kar raha tha — par score alag scale
    // par COMPARABLE nahi hai. Level 0 ke saare corners jeet jaate the
    // (199/200 octave 0 par), pyramid bekaar ho jaata tha.
    // Fix: har level se quota, phir interleave (round-robin).
    var byLevel = {};
    for (var j = 0; j < out.length; j++) {
      var lv2 = out[j].octave;
      if (!byLevel[lv2]) byLevel[lv2] = [];
      byLevel[lv2].push(out[j]);
    }
    for (var k3 in byLevel) byLevel[k3].sort(function (a, b) { return b.score - a.score; });
    var merged = [];
    var keys2 = Object.keys(byLevel).map(Number).sort(function (a, b) { return a - b; });
    var added = true;
    while (added && merged.length < maxC) {
      added = false;
      for (var ki = 0; ki < keys2.length && merged.length < maxC; ki++) {
        var arr = byLevel[keys2[ki]];
        if (arr && arr.length) { merged.push(arr.shift()); added = true; }
      }
    }
    return merged;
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
    // DEFAULT: OFF. Asli photo par test kiya — orientation se match
    // KHARAB hua (15% -> 10%, shift-only par 46% -> 40%). IC_Angle is
    // image par noisy hai. Jab tak better orientation na ho, off rakho.
    var useAngle = o.orientation === true;
    for (var i = 0; i < kps.length; i++) {
      if (useAngle) kps[i].angle = icAngle(g, w, h, kps[i], o.patchRadius);
      kps[i].desc = brief(g, w, h, kps[i], o.pairs,
                          useAngle ? kps[i].angle : 0);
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
    // SCALE PRIOR — agar dono keypoint ke paas kpScale hai, to alag scale
    // wale match ko thoda dand do. Isse galat scale wale match girte hain.
    var scaleTol = o.scaleTol === undefined ? 2.2 : o.scaleTol;
    var out = [];
    for (var i = 0; i < fa.length; i++) {
      var best = -1, bestD = 1e9, secondD = 1e9;
      for (var j = 0; j < fb.length; j++) {
        var d = hamming(fa[i].desc, fb[j].desc);
        if (d < bestD) { secondD = bestD; bestD = d; best = j; }
        else if (d < secondD) secondD = d;
      }
      if (best < 0 || bestD > maxDist) continue;
      // scale check
      if (scaleTol > 0 && fa[i].kpScale && fb[best].kpScale) {
        var sr = fa[i].kpScale / fb[best].kpScale;
        if (sr > scaleTol || sr < 1 / scaleTol) continue;
      }
      // ratio test — ambiguous match chhod do
      if (secondD < 1e9 && bestD > ratio * secondD) continue;
      out.push({ a: i, b: best, dist: bestD });
    }
    return out;
  }

  var api = { gray: gray, gradients: gradients, harris: harris,
              downscale: downscale, detectMultiScale: detectMultiScale,
              icAngle: icAngle, brief: brief, hamming: hamming, match: match,
              detectAndDescribe: detectAndDescribe, makePairs: makePairs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFFeatures = api;

})(typeof window !== 'undefined' ? window : this);
