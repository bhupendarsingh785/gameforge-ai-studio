/**
 * util.js — ek jagah, sab common helpers.
 *
 * ## Kyun — Arjun ne sahi pakda
 *
 * *"Tum hamesha galti karti ho — banane se pehle nahin dekhti ki mere
 * paas kya-kya hai. Ek jaise do function bana deti ho, naam alag rakh
 * deti ho."*
 *
 * Naapa (`tools/duplicate.js`): **3 exact + 5 near duplicate**.
 *
 *   key()     pathfind.js + platform_nav.js   (bilkul same)
 *   walk()    selfupgrade.js + testgen.js     (bilkul same)
 *   check()   browser_check.js + browser_suite.js (bilkul same)
 *   wrap()    posegraph.js + slam.js          (100% same)
 *   makeRng() neural.js  vs rng() proptest.js (86% same)
 *   fnv1a()   determinism.js vs hash() spec.js (82% same)
 *
 * **Ab sab yahan hain. Naya banane se pehle `tools/duplicate.js
 * --before <name>` chalao.**
 *
 * ## Niyam
 *
 * Ek function **ek jagah**. Agar do jagah chahiye to yahan se import
 * karo — copy mat karo.
 */
(function (root) {
  'use strict';

  /** Do coordinate ka unique string key — grid lookup ke liye. */
  function key(x, y) {
    return x + ',' + y;
  }

  /** Angle ko -π..π me wrap karo. */
  function wrap(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  /** Directory walk — `.js` file list. */
  function walkDir(dir, out, ext) {
    var fs = require('fs');
    var path = require('path');
    out = out || [];
    ext = ext || '.js';
    if (!fs.existsSync(dir)) return out;
    var entries = fs.readdirSync(dir, { withFileTypes: true });
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.name === 'node_modules' || e.name === '.git' || e.name === '__pycache__') continue;
      var fp = path.join(dir, e.name);
      if (e.isDirectory()) walkDir(fp, out, ext);
      else if (e.name.endsWith(ext)) out.push(fp);
    }
    return out;
  }

  /**
   * Seeded RNG — xorshift32. Deterministic.
   * @param {number} seed
   * @returns {function(): number} 0..1
   */
  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  /**
   * FNV-1a hash — string se 32-bit number.
   * @param {string} str
   * @returns {number}
   */
  function fnv1a(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /** Test result check — CLI tools ke liye. */
  function makeChecker() {
    var results = [];
    function check(name, pass, detail) {
      results.push({ name: name, pass: !!pass, detail: detail || '' });
      console.log('  ' + (pass ? '✅' : '❌') + ' ' + name + (detail ? '  ' + detail : ''));
      return !!pass;
    }
    check.results = results;
    return check;
  }

  /**
   * CLI argument — NUMBER. `--max 5` -> 5.
   * DUPLICATE THA — orchestrator.js, selfupgrade.js, mutate.js me same.
   */
  function argNum(name, def, argv) {
    var a = argv || process.argv;
    var i = a.indexOf(name);
    return i > 0 && a[i + 1] ? +a[i + 1] : def;
  }

  /**
   * CLI argument — STRING. `--file x.js` -> 'x.js'.
   * DUPLICATE THA — browser_check.js, browser_matrix.js, browser_suite.js.
   */
  function argStr(name, def, argv) {
    var a = argv || process.argv;
    var i = a.indexOf(name);
    return i > 0 && a[i + 1] ? a[i + 1] : def;
  }

  /** CLI flag — `--json` hai ya nahi. */
  function flag(name, argv) {
    return (argv || process.argv).includes(name);
  }

  var api = { key: key, wrap: wrap, walkDir: walkDir, makeRng: makeRng,
              fnv1a: fnv1a, makeChecker: makeChecker,
              argNum: argNum, argStr: argStr, flag: flag };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFUtil = api;
})(typeof window !== 'undefined' ? window : globalThis);
