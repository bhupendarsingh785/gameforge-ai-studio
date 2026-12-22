/**
 * proptest.js — property-based testing (fuzz + shrink).
 *
 * ## Kyun
 *
 * Example-based test kehta hai "yeh input -> yeh output". Property test
 * kehta hai "HAR input par yeh hamesha sach ho". Phir woh **hazaron random
 * input** khud banata hai.
 *
 * Maine haath se fuzz karke 2 bug pakde (Infinity propagate, timeToApex=0
 * se NaN). Property test wahi **apne aap** karta hai — aur jab fail ho to
 * input ko **chhota** karke (shrink) dikhata hai ki asli wajah kya thi.
 *
 * ## Research
 *
 * Hypothesis/QuickCheck ka core:
 *   - generator: random input banao
 *   - property: har input par invariant check karo
 *   - shrink: fail hua to input ko chhota karo taaki asli wajah mile
 *
 * Shrink zaroori hai: "x=1e15 par toota" bekaar hai; "x=1 par toota"
 * se bug turant samajh aata hai.
 */
(function (root) {
  'use strict';

  /** Seeded PRNG — deterministic. Math.random nahi. */
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5;  s >>>= 0;
      return s / 4294967296;
    };
  }

  /** Random int [lo, hi] */
  function rInt(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  /** Random float, kabhi-kabhi extreme */
  function rFloat(r, lo, hi) {
    var roll = r();
    if (roll < 0.05) return [0, -0, NaN, Infinity, -Infinity, 1e15, -1e15][rInt(r, 0, 6)];
    return lo + r() * (hi - lo);
  }
  /** Random pick */
  function rPick(r, arr) { return arr[rInt(r, 0, arr.length - 1)]; }

  /**
   * Property chalao.
   *
   * @param {string} name
   * @param {function} gen      (rng) => input
   * @param {function} prop     (input) => true | string  (string = fail kaaran)
   * @param {object} o          {runs, seed, shrink}
   */
  function check(name, gen, prop, o) {
    o = o || {};
    var runs = o.runs || 200;
    var seed = o.seed || 12345;
    var doShrink = o.shrink !== false;
    var r = rng(seed);

    for (var i = 0; i < runs; i++) {
      var input = gen(r);
      var res;
      try {
        res = prop(input);
      } catch (e) {
        res = 'exception: ' + (e && e.constructor ? e.constructor.name : '?') +
              ' — ' + String(e && e.message || e).slice(0, 60);
      }
      if (res !== true) {
        var small = doShrink ? shrink(input, prop, gen, r) : input;
        return { ok: false, name: name, runs: i + 1, seed: seed,
                 input: input, shrunk: small,
                 why: typeof res === 'string' ? res : 'property false' };
      }
    }
    return { ok: true, name: name, runs: runs, seed: seed };
  }

  /** Input ko chhota karo — jab tak toota rahe. */
  function shrink(input, prop, gen, r) {
    if (typeof input === 'number') {
      var cur = input;
      for (var step = 0; step < 60; step++) {
        var cand = cur / 2;
        if (!isFinite(cand) || cand === cur) cand = cur > 0 ? cur - 1 : cur + 1;
        if (cand === cur) break;
        var res;
        try { res = prop(cand); } catch (e) { res = false; }
        if (res !== true) cur = cand; else break;
      }
      return cur;
    }
    if (Array.isArray(input)) {
      var arr = input.slice();
      for (var i = arr.length - 1; i >= 0 && arr.length > 1; i--) {
        var t = arr.slice(); t.splice(i, 1);
        var rr; try { rr = prop(t); } catch (e) { rr = false; }
        if (rr !== true) arr = t;
      }
      return arr;
    }
    if (input && typeof input === 'object') {
      var out = {};
      var keys = Object.keys(input);
      for (var k = 0; k < keys.length; k++) {
        out[keys[k]] = input[keys[k]];
      }
      // numeric fields ko 0 ki taraf kheenchо
      for (var kk in out) {
        if (typeof out[kk] === 'number' && isFinite(out[kk]) && out[kk] !== 0) {
          var trial = Object.assign({}, out); trial[kk] = 0;
          var r2; try { r2 = prop(trial); } catch (e) { r2 = false; }
          if (r2 !== true) out = trial;
        }
      }
      return out;
    }
    return input;
  }

  /** Sab property chalao, ek summary do. */
  function suite(properties) {
    var results = [];
    for (var i = 0; i < properties.length; i++) {
      var p = properties[i];
      results.push(check(p.name, p.gen, p.prop, p.opts));
    }
    var bad = results.filter(function (x) { return !x.ok; });
    return { results: results, passed: results.length - bad.length,
             failed: bad.length, ok: bad.length === 0 };
  }

  var api = { rng: rng, rInt: rInt, rFloat: rFloat, rPick: rPick,
              check: check, shrink: shrink, suite: suite };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPropTest = api;

})(typeof window !== 'undefined' ? window : this);
