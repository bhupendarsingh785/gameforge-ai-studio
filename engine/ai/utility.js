/**
 * utility.js — Utility AI: score-based decision.
 *
 * ## Research
 *
 * `zkat/big-brain` (1,298★) — utility AI for Bevy.
 * `luxkun/ReGoap` (1,124★) — GOAP.
 *
 * ## FSM se farak
 *
 * Mera `brain.js` **FSM** hai: state → fixed transition. "agar dekha to
 * chase karo". Yeh simple hai par **ek waqt me ek hi cheez** sochta hai.
 *
 * **Utility AI** har action ko **score** deta hai aur sabse zyada wala
 * chunta hai. Isse behaviour **smooth** hota hai: bhookh 0.9 aur dushman
 * 0.4 door hai to khaana pehle. FSM me iske liye alag state banana padta.
 *
 * ## Score kaise
 *
 * Har consideration ek 0-1 value deta hai. Sabko multiply karke score
 * banta hai (big-brain ka tareeka). 0 kahin bhi ho to score 0 — isliye
 * "kabhi nahi" wale case automatically band ho jaate hain.
 *
 * **Response curve** zaroori hai: linear se sab average lagta hai.
 * Quadratic se faisla tez hota hai (0.5 → 0.25).
 */
(function (root) {
  'use strict';

  /** Response curves — raw 0-1 ko tune karte hain. */
  const CURVES = {
    linear: function (x) { return x; },
    quad: function (x) { return x * x; },
    cubic: function (x) { return x * x * x; },
    inv: function (x) { return 1 - x; },
    // 0.5 par sabse tez badhta hai — "ya to hai ya nahi"
    logistic: function (x) { return 1 / (1 + Math.exp(-12 * (x - 0.5))); },
    // threshold — isse neeche 0
    step: function (x, t) { return x >= (t === undefined ? 0.5 : t) ? 1 : 0; }
  };

  /**
   * Ek action.
   * @param {string} name
   * @param {Array} considerations  [{score: fn(world) -> 0..1, curve: 'quad'}]
   * @param {number} weight
   * @param {function} run          (world, dt) => void
   */
  function Action(name, considerations, weight, run) {
    this.name = name;
    this.considerations = considerations || [];
    this.weight = weight === undefined ? 1 : weight;
    this.run = run || function () {};
  }

  /** Action ka score — sab consideration multiply. */
  Action.prototype.score = function (world) {
    var s = this.weight;
    for (var i = 0; i < this.considerations.length; i++) {
      const c = this.considerations[i];
      var raw;
      try { raw = c.score(world); } catch (e) { raw = 0; }
      if (!isFinite(raw)) raw = 0;
      raw = Math.max(0, Math.min(1, raw));
      const curve = CURVES[c.curve] || CURVES.linear;
      s *= (c.threshold !== undefined) ? CURVES.step(raw, c.threshold) : curve(raw);
      if (s === 0) return 0;        // jaldi nikalo
    }
    return s;
  };

  /** Utility brain — sab actions ka score, sabse zyada wala chuno. */
  function Brain(actions, opts) {
    opts = opts || {};
    this.actions = actions || [];
    // histeresis — purana action ko thoda bonus, warna flicker hota hai
    this.bonus = opts.bonus === undefined ? 0.1 : opts.bonus;
    this.current = null;
    this.currentScore = 0;
    this.lastScores = {};
    this.switches = 0;
  }

  Brain.prototype.pick = function (world) {
    var best = null, bestScore = -1;
    const scores = {};
    for (var i = 0; i < this.actions.length; i++) {
      var a = this.actions[i];
      var s = a.score(world);
      scores[a.name] = s;
      // histeresis — jo abhi chal raha hai use bonus
      if (this.current && a.name === this.current.name) s += this.bonus;
      if (s > bestScore) { bestScore = s; best = a; }
    }
    this.lastScores = scores;
    if (best && (!this.current || best.name !== this.current.name)) {
      this.switches++;
      this.current = best;
      this.currentScore = bestScore;
    }
    return this.current;
  };

  Brain.prototype.update = function (world, dt) {
    var a = this.pick(world);
    if (a && a.score(world) > 0) a.run(world, dt);
    return a ? a.name : null;
  };

  const api = { Action: Action, Brain: Brain, CURVES: CURVES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFUtility = api;

})(typeof window !== 'undefined' ? window : this);
