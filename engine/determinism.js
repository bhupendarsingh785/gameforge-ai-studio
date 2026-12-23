/**
 * determinism.js — simulation sach me deterministic hai? PROVE karo.
 *
 * ## Research
 *
 * Scientropic "Determinism and floating point in game physics":
 *   "The simplest test is to run the same scenario twice and compare a hash
 *    of all positions and velocities at every step; any difference shows the
 *    first step where divergence began."
 *
 *   Non-determinism ke 6 source:
 *     1. Variable time step      -> mera fixed 120 Hz (theek)
 *     2. Uninitialised data      -> JS me undefined, par hum explicit rakhte
 *     3. Iteration order         -> JS Map/Set insertion order (theek)
 *     4. Multithreading          -> nahi hai
 *     5. Random numbers          -> seeded LCG (forge/spec.js), audio me
 *                                   Math.random par woh simulation nahi
 *     6. Floating point          -> same machine, same build = same bits
 *
 * Balaur engine: "--trace-digest writes a hash of the world each tick. Two
 * runs that differ parted at the first differing line."
 *
 * ## Kyun zaroori
 *
 * Mera `replay.js` input record karta hai. Par agar simulation deterministic
 * nahi hai, to replay **alag chalega** — aur bug reproduce nahi hoga.
 * Ab tak maine yeh kabhi verify nahi kiya tha.
 */
(function (root) {
  'use strict';

  /**
   * FNV-1a 32-bit — chhota, tez, achha distribution.
   * Har number ko uske IEEE-754 bits se hash karta hai (toString nahi —
   * woh precision kho deta hai).
   */
  function fnv1a(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /** Float ke exact bits — DataView se. */
  var _buf = new ArrayBuffer(8);
  var _dv = new DataView(_buf);

  function floatBits(f) {
    if (!isFinite(f)) return 'NaN';        // NaN/Inf alag se
    _dv.setFloat64(0, f, true);
    // dono 32-bit halves hex me
    return _dv.getUint32(0, true).toString(16) + ':' +
           _dv.getUint32(4, true).toString(16);
  }

  /**
   * World ka state hash.
   * @param {object} o  {bodies:[], extra:{}}
   */
  function hashState(o) {
    var parts = [];
    // FOOTGUN FIX — agar seedha array diya jaye to use bodies maano.
    // Pehle `o.bodies` undefined hota tha, parts khaali rehta, aur
    // fnv1a('') hamesha wahi constant (2166136261) deta tha — chup-chaap
    // galat "deterministic" result. Test ne pakda.
    var bodies = Array.isArray(o) ? o : ((o && o.bodies) || []);
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b) continue;
      parts.push(
        (b.id !== undefined ? b.id : i) + ',' +
        floatBits(b.x) + ',' + floatBits(b.y) + ',' +
        floatBits(b.vx) + ',' + floatBits(b.vy) + ',' +
        (b.onGround ? 1 : 0)
      );
    }
    // extra scalar state (score, tick, anim frame...)
    var extra = (o && o.extra) || {};
    var keys = Object.keys(extra).sort();      // SORTED — order deterministic
    for (var k = 0; k < keys.length; k++) {
      var v = extra[keys[k]];
      parts.push(keys[k] + '=' + (typeof v === 'number' ? floatBits(v) : String(v)));
    }
    return fnv1a(parts.join('|'));
  }

  /**
   * Ek run chalao aur har tick ka digest lo.
   *
   * @param {function} setup   () => {bodies, step(dt, input), state()}
   * @param {Array} inputs     per-tick input
   * @param {number} dt
   * @returns {Array<number>}  per-tick hash
   */
  function traceRun(setup, inputs, dt) {
    var w = setup();
    var digests = [];
    digests.push(hashState(w.state ? w.state() : w));
    for (var i = 0; i < inputs.length; i++) {
      w.step(dt, inputs[i] || {});
      digests.push(hashState(w.state ? w.state() : w));
    }
    return digests;
  }

  /**
   * Do run chalao, tulna karo. Pehla farak kahan?
   *
   * @returns {object} {ok, ticks, firstDiff, digestA, digestB}
   */
  function verify(setup, inputs, dt) {
    var a = traceRun(setup, inputs, dt);
    var b = traceRun(setup, inputs, dt);
    var n = Math.min(a.length, b.length);
    for (var i = 0; i < n; i++) {
      if (a[i] !== b[i]) {
        return { ok: false, ticks: n, firstDiff: i,
                 digestA: a[i], digestB: b[i],
                 msg: 'tick ' + i + ' par farak: ' + a[i] + ' vs ' + b[i] };
      }
    }
    if (a.length !== b.length) {
      return { ok: false, ticks: n, firstDiff: n,
               msg: 'lambai alag: ' + a.length + ' vs ' + b.length };
    }
    return { ok: true, ticks: n, firstDiff: -1,
             msg: n + ' tick, sab hash same' };
  }

  /**
   * Ek run ko dobara chalao aur digest compare karo — replay ke liye.
   * Replay tabhi kaam karega jab yeh pass ho.
   */
  function replayMatches(setup, inputs, dt, expected) {
    var got = traceRun(setup, inputs, dt);
    var n = Math.min(got.length, expected.length);
    for (var i = 0; i < n; i++) {
      if (got[i] !== expected[i]) {
        return { ok: false, firstDiff: i, got: got[i], want: expected[i] };
      }
    }
    return { ok: got.length === expected.length, firstDiff: -1 };
  }

  /**
   * PRECISION DRIFT — float32 vs float64 kitna farak karta hai?
   *
   * Research (Scientropic): "Different precision: older x86 used 80-bit
   * internal registers... consoles, phones and PCs may use different
   * instruction sets." Matlab: alag machine par float alag ho sakta hai.
   *
   * Yeh tool naapta hai kitna. Agar drift bada hai to **replay doosri
   * machine par alag chalega** — yeh saaf batana chahiye, chhupana nahi.
   *
   * @param {function} setup  () => {bodies, step, round?}
   * @param {Array} inputs
   * @param {number} dt
   * @returns {object} {drift, firstDiff, ticks}
   */
  function precisionDrift(setup, inputs, dt) {
    function run(round) {
      var w = setup();
      var bodies = w.bodies();
      var trace = [];
      for (var i = 0; i < inputs.length; i++) {
        w.step(dt, inputs[i] || {});
        if (round) {
          for (var j = 0; j < bodies.length; j++) {
            var b = bodies[j];
            b.x = Math.fround(b.x); b.y = Math.fround(b.y);
            b.vx = Math.fround(b.vx); b.vy = Math.fround(b.vy);
          }
        }
        trace.push(hashState({ bodies: bodies }));
      }
      return trace;
    }
    var a = run(false), b = run(true);
    for (var i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] !== b[i]) {
        return { ok: false, drift: true, firstDiff: i, ticks: a.length,
                 msg: 'float32/float64 tick ' + i + ' par alag ho gaye' };
      }
    }
    return { ok: true, drift: false, firstDiff: -1, ticks: a.length,
             msg: a.length + ' tick tak precision se farak nahi' };
  }

  var api = { fnv1a: fnv1a, floatBits: floatBits, hashState: hashState,
              traceRun: traceRun, verify: verify,
              replayMatches: replayMatches, precisionDrift: precisionDrift };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFDeterminism = api;

})(typeof window !== 'undefined' ? window : this);
