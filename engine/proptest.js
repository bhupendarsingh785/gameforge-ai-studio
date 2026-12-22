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

  /** Ek path par value set karke naya input banao (deep copy). */
  function withAt(root, path, value) {
    if (path.length === 0) return value;
    var out = Array.isArray(root) ? root.slice() : Object.assign({}, root);
    var k = path[0];
    out[k] = withAt(root[k], path.slice(1), value);
    return out;
  }

  /**
   * Input ko chhota karo — jab tak toota rahe. NESTED bhi.
   *
   * Structure NAHI todta: sirf scalar values chhoti karta hai, object/array
   * ke andar recurse karta hai. Pehle `{}` bhi try karta tha — usse nested
   * structure mit jaata tha aur shrink bekaam ho jaata tha.
   */
  function shrink(input, prop, gen, r, depth) {
    depth = depth || 0;
    if (depth > 8) return input;
    var cur = input;

    function fails(v) {
      try { return prop(v) !== true; } catch (e) { return true; }
    }

    function walk(path) {
      var node = cur;
      for (var i = 0; i < path.length; i++) node = node[path[i]];

      if (typeof node === 'number' && isFinite(node) && node !== 0) {
        // aadha karo, phir 0 ki taraf
        var steps = 0;
        while (steps++ < 40) {
          var nv = cur;
          for (var i2 = 0; i2 < path.length; i2++) nv = nv[path[i2]];
          var cand = nv / 2;
          if (!isFinite(cand) || cand === nv) cand = nv > 0 ? nv - 1 : nv + 1;
          if (cand === nv) break;
          var t = withAt(cur, path, cand);
          if (fails(t)) cur = t; else break;
        }
        return;
      }
      if (typeof node === 'string' && node.length > 0) {
        var t2 = withAt(cur, path, '');
        if (fails(t2)) cur = t2;
        return;
      }
      if (Array.isArray(node)) {
        // peeche se element hatao
        for (var ai = node.length - 1; ai >= 0 && node.length > 1; ai--) {
          var t3 = withAt(cur, path, node.slice(0, ai).concat(node.slice(ai + 1)));
          if (fails(t3)) cur = t3;
        }
        // andar recurse
        for (var aj = 0; aj < node.length; aj++) walk(path.concat([aj]));
        return;
      }
      if (node && typeof node === 'object') {
        var keys = Object.keys(node);
        for (var ki = 0; ki < keys.length; ki++) walk(path.concat([keys[ki]]));
      }
    }

    walk([]);
    return cur;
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
