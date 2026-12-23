/**
 * tracking.js — path tracking: A* ka raasta kaise FOLLOW karein.
 *
 * ## Kami jo thi
 *
 * Mere paas `pathfind.js` (A*) aur `platform_nav.js` hain — woh **raasta
 * dhoondhte** hain. Par raasta milne ke baad use **follow** kaun kare?
 * Platformer me main seedha "x ki taraf chalo" karta tha — woh **tracking
 * nahi** hai, woh dumb hai. Character kataar me nahi chalta.
 *
 * ## Research
 *
 * `AtsushiSakai/PythonRobotics` (31,171★) — PathTracking module.
 * `pure_pursuit.py` se:
 *
 *   alpha = atan2(ty - rear_y, tx - rear_x) - yaw
 *   delta = atan2(2 * WB * sin(alpha) / Lf, 1.0)
 *
 * Matlab: aage ek point pakdo (look-ahead), uski taraf steering angle
 * nikalo. **Lf jitna bada, turn utna smooth** (par late).
 *
 * DWA (Dynamic Window Approach) — Fox et al. 1997, CMU. Velocity space me
 * sirf woh (v, omega) lo jo ek tick me pahunch sakte hain, phir unme se
 * sabse achha chuno (obstacle door + goal paas + speed zyada).
 *
 * ## Kyun games me kaam ka
 *
 * NPC ko A* ka raasta follow karana ho, ya camera ko smooth path par
 * chalana ho — yahi dono algorithm lagte hain.
 */
(function (root) {
  'use strict';

  function wrapAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  // ── PURE PURSUIT ───────────────────────────────────────────────────
  /**
   * @param {object} o  {wheelBase, lookAhead, lookAheadGain, maxSteer}
   */
  function PurePursuit(o) {
    o = o || {};
    this.wb = o.wheelBase === undefined ? 2.9 : o.wheelBase;
    this.lf = o.lookAhead === undefined ? 2.0 : o.lookAhead;
    this.gain = o.lookAheadGain === undefined ? 0.1 : o.lookAheadGain;
    this.maxSteer = o.maxSteer === undefined ? Math.PI / 4 : o.maxSteer;
    this.steer = 0;
    this.targetIndex = 0;
  }

  /** Speed ke hisaab se look-ahead — tez chalo to door dekho. */
  PurePursuit.prototype.lookAheadDist = function (speed) {
    return this.lf + this.gain * Math.abs(speed);
  };

  /** Path par agla target point — look-ahead distance par. */
  PurePursuit.prototype.target = function (path, x, y) {
    if (!path || !path.length) return null;
    var d = this.lookAheadDist(0);
    // sabse paas wala point dhoondo, phir usse aage look-ahead
    var best = 0, bestD = Infinity;
    for (var i = 0; i < path.length; i++) {
      const dd = (path[i].x - x) * (path[i].x - x) + (path[i].y - y) * (path[i].y - y);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    this.targetIndex = best;
    var acc = 0;
    for (var j = best; j < path.length - 1; j++) {
      const seg = Math.hypot(path[j + 1].x - path[j].x, path[j + 1].y - path[j].y);
      acc += seg;
      if (acc >= d) return path[j + 1];
    }
    return path[path.length - 1];
  };

  /**
   * Steering angle — pure pursuit formula.
   * @returns {number} delta (rad), maxSteer me clamp
   */
  PurePursuit.prototype.steerTo = function (x, y, yaw, target) {
    if (!target) return 0;
    var alpha = Math.atan2(target.y - y, target.x - x) - yaw;
    alpha = wrapAngle(alpha);
    const ld = Math.max(0.1, Math.hypot(target.x - x, target.y - y));
    var delta = Math.atan2(2 * this.wb * Math.sin(alpha) / ld, 1.0);
    if (delta > this.maxSteer) delta = this.maxSteer;
    if (delta < -this.maxSteer) delta = -this.maxSteer;
    this.steer = delta;
    return delta;
  };

  /** Ek step — state update (bicycle model) + steering. */
  PurePursuit.prototype.step = function (state, path, speed, dt) {
    const t = this.target(path, state.x, state.y);
    var delta = this.steerTo(state.x, state.y, state.yaw, t);
    state.x += speed * Math.cos(state.yaw) * dt;
    state.y += speed * Math.sin(state.yaw) * dt;
    state.yaw = wrapAngle(state.yaw + speed / this.wb * Math.tan(delta) * dt);
    return { steer: delta, target: t };
  };

  /** Path khatam? */
  PurePursuit.prototype.atEnd = function (state, path, tol) {
    if (!path || !path.length) return true;
    const last = path[path.length - 1];
    return Math.hypot(last.x - state.x, last.y - state.y) < (tol || 0.5);
  };

  // ── DWA (Dynamic Window Approach) ──────────────────────────────────
  /**
   * Holonomic ke liye — velocity space me search.
   * @param {object} o  {maxSpeed, maxOmega, accel, alpha, obstacles(fn)}
   */
  function DWA(o) {
    o = o || {};
    this.maxV = o.maxSpeed === undefined ? 2.0 : o.maxSpeed;
    this.maxW = o.maxOmega === undefined ? 2.0 : o.maxOmega;
    this.accel = o.accel === undefined ? 3.0 : o.accel;
    this.alpha = o.alpha === undefined ? 0.4 : o.alpha;
    this.vSamples = o.vSamples === undefined ? 5 : o.vSamples;
    this.wSamples = o.wSamples === undefined ? 7 : o.wSamples;
    this.simTime = o.simTime === undefined ? 1.0 : o.simTime;
    this.obstacles = o.obstacles || function () { return []; };
    this.lastV = 0;
    this.lastW = 0;
  }

  /**
   * Best (v, omega) — dynamic window me.
   * @returns {{v, w, score}}
   */
  DWA.prototype.plan = function (state, goal, dt) {
    dt = dt || 0.1;
    // DYNAMIC WINDOW — ek tick me pahunch sakne wali velocity
    const vMin = Math.max(0, this.lastV - this.accel * dt);
    const vMax = Math.min(this.maxV, this.lastV + this.accel * dt);
    const wMin = Math.max(-this.maxW, this.lastW - this.accel * dt);
    const wMax = Math.min(this.maxW, this.lastW + this.accel * dt);

    const obs = this.obstacles();
    var best = { v: 0, w: 0, score: -Infinity };

    for (var i = 0; i <= this.vSamples; i++) {
      const v = vMin + (vMax - vMin) * (i / this.vSamples);
      for (var j = 0; j <= this.wSamples; j++) {
        const w = wMin + (wMax - wMin) * (j / this.wSamples);
        const s = this._score(state, goal, v, w, obs, dt);
        if (s > best.score) best = { v: v, w: w, score: s };
      }
    }
    this.lastV = best.v;
    this.lastW = best.w;
    return best;
  };

  DWA.prototype._score = function (state, goal, v, w, obs, dt) {
    // trajectory simulate
    var x = state.x, y = state.y, yaw = state.yaw || 0;
    const steps = Math.max(1, Math.round(this.simTime / dt));
    var minObs = Infinity;
    for (var k = 0; k < steps; k++) {
      x += v * Math.cos(yaw) * dt;
      y += v * Math.sin(yaw) * dt;
      yaw += w * dt;
      for (var o = 0; o < obs.length; o++) {
        var d = Math.hypot(obs[o].x - x, obs[o].y - y) - (obs[o].r || 0.3);
        if (d < minObs) minObs = d;
      }
    }
    if (minObs < 0.2) return -1000;          // takra gaya
    const distToGoal = Math.hypot(goal.x - x, goal.y - y);
    const startDist = Math.hypot(goal.x - state.x, goal.y - state.y);
    // teen term: goal ki taraf, obstacle se door, speed zyada
    const heading = (startDist - distToGoal) / Math.max(0.001, startDist);
    const clearance = Math.min(1, minObs / 2);
    const speed = v / this.maxV;
    return this.alpha * heading + 0.3 * clearance + 0.2 * speed;
  };

  const api = { PurePursuit: PurePursuit, DWA: DWA, wrapAngle: wrapAngle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFTracking = api;

})(typeof window !== 'undefined' ? window : this);
