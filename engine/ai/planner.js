/**
 * planner.js — GOAP + LEARNED utility. Utility AI se aage.
 *
 * ## Utility AI ki seema (research se)
 *
 * MDPI "A Survey of Planning and Learning in Games" (2020):
 *   "FSMs and BTs give full authoring control... but the agents CANNOT PLAN
 *    FURTHER AHEAD in time (i.e., long-term plans), and support for
 *    multi-agent coordination is also very limited. Planners were therefore
 *    introduced in video games in order to address some of these
 *    shortcomings."
 *
 * F.E.A.R. (2005) pehla commercial game tha jisne planner (GOAP) use kiya.
 *
 * **Mera utility.js** ek waqt ka faisla leta hai — "abhi kya karun".
 * Woh **plan nahi** kar sakta: "pehle bandook lo, phir dushman maro" —
 * kyunki usey pata nahi ki ek action doosre ko enable karta hai.
 *
 * ## Yeh kya jodta hai
 *
 * 1. **GOAP planning** — preconditions + effects wale actions par A*.
 *    Plan = actions ki sequence jo goal tak le jaaye.
 *
 * 2. **LEARNED value** — har action ki value **experience se** badalti hai
 *    (Monte Carlo update, HTN+RL paper se):
 *      Q(a) = Q(a) + alpha * (return - Q(a))
 *    Static weight nahi — jo action asli me kaam karta hai woh upar aata hai.
 *
 * 3. **Cost = 1/value** — planner sasta raasta dhoondta hai, par "sasta"
 *    ka matlab ab **jo asli me kaam karta hai**.
 *
 * Yeh static utility AI se aage hai: woh seekh nahi sakta, yeh seekhta hai.
 */
(function (root) {
  'use strict';

  // ── world state ────────────────────────────────────────────────────
  /**
   * Facts ka set. `{ hasGun: true, enemyDead: false }`
   * Sirf boolean — isse state comparison sasta rehta hai.
   */
  function State(facts) {
    this.facts = {};
    if (facts) for (var k in facts) this.facts[k] = !!facts[k];
  }

  State.prototype.has = function (k) { return !!this.facts[k]; };

  State.prototype.key = function () {
    const keys = Object.keys(this.facts).sort();
    var out = '';
    // BUG: mutation '`<`' -> '`<=`' commit ho gaya tha (leftover .mutbak
    // se). keys[keys.length] undefined hai -> key me "undefined:0;" jud
    // jaata tha.
    for (var i = 0; i < keys.length; i++) {
      out += keys[i] + ':' + (this.facts[keys[i]] ? '1' : '0') + ';';
    }
    return out;
  };

  State.prototype.clone = function () { return new State(this.facts); };

  /** Effects lagao — naya state. */
  State.prototype.apply = function (effects) {
    const s = this.clone();
    for (var k in effects) s.facts[k] = !!effects[k];
    return s;
  };

  /** Preconditions poori hain? */
  State.prototype.satisfies = function (pre) {
    if (!pre) return true;
    for (var k in pre) if (!!this.facts[k] !== !!pre[k]) return false;
    return true;
  };

  /** Goal pura hua? */
  State.prototype.goalMet = function (goal) {
    return this.satisfies(goal);
  };

  // ── action ─────────────────────────────────────────────────────────
  /**
   * @param {string} name
   * @param {object} pre    preconditions { fact: true }
   * @param {object} eff    effects { fact: true }
   * @param {object} o      { cost, value, risk }
   */
  function Action(name, pre, eff, o) {
    o = o || {};
    this.name = name;
    this.pre = pre || {};
    this.eff = eff || {};
    this.baseCost = o.cost === undefined ? 1 : o.cost;
    this.risk = o.risk === undefined ? 0 : o.risk;   // 0-1, fail hone ka
    // LEARNED — experience se badalta hai
    this.value = o.value === undefined ? 1 : o.value;
    this.tries = 0;
    this.successes = 0;
  }

  /** Abhi ka cost — value se divide (jo kaam karta hai woh sasta). */
  Action.prototype.cost = function () {
    var v = Math.max(0.05, Math.min(5, this.value));
    return this.baseCost / v;
  };

  /** Success rate — naapo hua. */
  Action.prototype.successRate = function () {
    return this.tries === 0 ? 1 - this.risk : this.successes / this.tries;
  };

  /** Experience se seekho — Monte Carlo update (alpha = step size). */
  Action.prototype.learn = function (success, reward, alpha) {
    alpha = alpha === undefined ? 0.2 : alpha;
    this.tries++;
    if (success) this.successes++;
    const r = success ? (reward === undefined ? 1 : reward) : 0;
    // Q(a) = Q(a) + alpha * (return - Q(a))
    this.value = this.value + alpha * (r - this.value);
    if (this.value < 0.05) this.value = 0.05;
    return this.value;
  };

  // ── planner ────────────────────────────────────────────────────────
  function Planner(actions, opts) {
    opts = opts || {};
    this.actions = actions || [];
    this.maxNodes = opts.maxNodes === undefined ? 4000 : opts.maxNodes;
    this.maxDepth = opts.maxDepth === undefined ? 6 : opts.maxDepth;
    this.lastExpanded = 0;
  }

  /**
   * A* over state space — goal tak sasta plan.
   *
   * Heuristic: kitne goal facts abhi missing hain (admissible — har action
   * ek hi fact badal sakta hai, isliye kam se kam utne action chahiye).
   *
   * @returns {Array|null} actions ki sequence, ya null
   */
  Planner.prototype.plan = function (start, goal) {
    if (start.goalMet(goal)) return [];
    const open = [{ state: start, plan: [], cost: 0, h: heuristic(start, goal) }];
    const seen = {};
    seen[start.key()] = 0;
    var expanded = 0;

    while (open.length && expanded < this.maxNodes) {
      // sabse kam f = g + h
      var bi = 0;
      for (var i = 1; i < open.length; i++) {
        if (open[i].cost + open[i].h < open[bi].cost + open[bi].h) bi = i;
      }
      const node = open.splice(bi, 1)[0];
      expanded++;

      // GOAL CHECK POP PAR — push par nahi.
      // Bug tha: push karte waqt hi goal milne par return kar dete the,
      // isliye pehla mila plan jeet jaata tha (A* optimal nahi rehta).
      // Ab A* sahi: sabse kam f wala node pop hone par hi goal check.
      if (node.state.goalMet(goal)) {
        this.lastExpanded = expanded;
        return node.plan;
      }

      if (node.plan.length >= this.maxDepth) continue;

      for (var a = 0; a < this.actions.length; a++) {
        var act = this.actions[a];
        if (!node.state.satisfies(act.pre)) continue;
        const next = node.state.apply(act.eff);
        // bekaar action (kuch nahi badla) — skip
        if (next.key() === node.state.key()) continue;

        const ncost = node.cost + act.cost();
        const k = next.key();
        if (seen[k] !== undefined && seen[k] <= ncost) continue;
        seen[k] = ncost;

        open.push({ state: next, plan: node.plan.concat([act]), cost: ncost,
                    h: heuristic(next, goal) });
      }
    }
    this.lastExpanded = expanded;
    return null;
  };

  /** Goal tak nahi pahunch sakte to kya missing hai? */
  Planner.prototype.explain = function (start, goal) {
    const missing = [];
    for (var k in goal) {
      if (!!start.facts[k] !== !!goal[k]) missing.push(k);
    }
    const unreachable = [];
    for (var i = 0; i < missing.length; i++) {
      var f = missing[i];
      var can = false;
      for (var a = 0; a < this.actions.length; a++) {
        if (this.actions[a].eff[f] === goal[f]) { can = true; break; }
      }
      if (!can) unreachable.push(f);
    }
    return { missing: missing, unreachable: unreachable };
  };

  function heuristic(state, goal) {
    var n = 0;
    for (var k in goal) if (!!state.facts[k] !== !!goal[k]) n++;
    return n;
  }

  // ── brain: plan + learn ────────────────────────────────────────────
  /**
   * Planner + learner ek saath.
   *
   * `decide()` plan banata hai, `report()` outcome se seekhta hai.
   */
  function Brain(actions, opts) {
    opts = opts || {};
    this.planner = new Planner(actions, opts);
    this.alpha = opts.alpha === undefined ? 0.2 : opts.alpha;
    this.plan_ = null;
    this.planIndex = 0;
    this.goal = null;
    this.replans = 0;
    this.history = [];
  }

  Brain.prototype.setGoal = function (goal) {
    this.goal = goal;
    this.plan_ = null;
    this.planIndex = 0;
  };

  /** Agla action — plan se. Plan nahi to dobara banao. */
  Brain.prototype.next = function (state) {
    if (!this.goal) return null;
    if (state.goalMet(this.goal)) { this.plan_ = null; return null; }

    // CACHE CHECK — agar duniya badal gayi aur current action ab bhi
    // applicable hai kya? Nahi to plan dobara banao.
    // Bug tha: plan cache ho jaata tha aur duniya badalne par bhi purana
    // action chalta rehta tha (precondition meet na hone par bhi).
    if (this.plan_ && this.planIndex < this.plan_.length) {
      const cur = this.plan_[this.planIndex];
      if (cur && !state.satisfies(cur.pre)) {
        this.plan_ = null;
        this.planIndex = 0;
      }
    }

    if (!this.plan_ || this.planIndex >= this.plan_.length) {
      this.plan_ = this.planner.plan(state, this.goal);
      this.planIndex = 0;
      if (this.plan_) this.replans++;
      if (!this.plan_ || !this.plan_.length) return null;
    }
    return this.plan_[this.planIndex];
  };

  /**
   * Outcome batao — brain seekhta hai.
   * @param {boolean} success  action chala?
   * @param {number} reward    kitna fayda (0-1)
   */
  Brain.prototype.report = function (success, reward) {
    if (!this.plan_ || this.planIndex >= this.plan_.length) return null;
    var act = this.plan_[this.planIndex];
    var v = act.learn(success, reward, this.alpha);
    this.history.push({ action: act.name, success: !!success, value: v });
    if (this.history.length >= 200) this.history.shift();
    if (success) {
      this.planIndex++;
    } else {
      // fail hua — plan dobara banao (naya raasta)
      this.plan_ = null;
      this.planIndex = 0;
    }
    return v;
  };

  /** Sab actions ki abhi ki value — report ke liye. */
  Brain.prototype.values = function () {
    var out = {};
    for (var i = 0; i < this.planner.actions.length; i++) {
      var a = this.planner.actions[i];
      out[a.name] = { value: a.value, rate: a.successRate(), tries: a.tries };
    }
    return out;
  };

  const api = { State: State, Action: Action, Planner: Planner, Brain: Brain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPlanner = api;

})(typeof window !== 'undefined' ? window : this);
