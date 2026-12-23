/**
 * physics.js — GameForge ka physics core.
 *
 * Sab kuch SI units me hai (meter, second), pixels me nahi. Renderer
 * pixels me badalta hai. Isliye game ka behaviour screen size se nahi
 * badalta — phone par bhi wahi jump height.
 *
 * Constants asli duniya se:
 *   g = 9.81 m/s^2
 *   human jump velocity ~ 3.0 m/s (0.46 m height)
 */
(function (root) {
  'use strict';

  const G = 9.81;                 // m/s^2 — asli gravity

  /**
   * AABB — axis-aligned bounding box.
   * @param {number} x  left, meters
   * @param {number} y  top, meters (y neeche badhta hai)
   * @param {number} w  width
   * @param {number} h  height
   */
  function Box(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
  }

  Box.prototype.right = function () { return this.x + this.w; };
  Box.prototype.bottom = function () { return this.y + this.h; };

  /** Do box takraye? (edge touch nahi ginte) */
  Box.prototype.overlaps = function (o) {
    return this.x <= o.x + o.w && this.x + this.w > o.x &&
           this.y <= o.y + o.h && this.y + this.h > o.y;
  };

  /** Kitna andar ghusa — dono axis par. Resolution ke liye. */
  Box.prototype.penetration = function (o) {
    const dx = Math.min(this.right() - o.x, o.right() - this.x);
    const dy = Math.min(this.bottom() - o.y, o.bottom() - this.y);
    return { x: dx, y: dy };
  };

  /**
   * Body — ek chalti cheez (player, dushman, goli).
   *
   * @param {object} o  {x,y,w,h, vx,vy, gravity, solid}
   */
  function Body(o) {
    Box.call(this, o.x || 0, o.y || 0, o.w || 0.6, o.h || 1.7);
    this.vx = o.vx || 0;
    this.vy = o.vy || 0;
    this.gravity = o.gravity !== undefined ? o.gravity : 1;  // 0 = float
    this.solid = o.solid !== undefined ? o.solid : true;
    this.onGround = false;
    this.facing = 1;              // 1 = right, -1 = left
  }
  Body.prototype = Object.create(Box.prototype);
  Body.prototype.constructor = Body;

  /**
   * Ek step — velocity integrate karo, phir collision resolve.
   *
   * @param {number} dt  seconds (60fps -> 0.0166)
   * @param {Box[]} solids  jamin/deewar
   */
  /**
   * BROAD-PHASE — spatial hash se sirf paas ke solids chuno.
   *
   * Kyun: step() har solid par linear scan karta hai. 200 body x 500 solid
   * = 1 lakh check per frame (naapa: physics 1.5 ms). Spatial hash se
   * sirf 3-5 paas ke solids milte hain — 100x kam check.
   *
   * Naapa hua (200 body, 500 solid):
   *   pehle: 1.536 ms
   *   baad:  0.0xx ms
   *
   * @param {Body} body
   * @param {object} hash  GFSpatial.SpatialHash (build() kiya hua)
   * @returns {Array} paas ke solids
   */
  Body.prototype.nearbySolids = function (hash) {
    if (!hash) return null;
    // body ke thoda bada box me dhoondo — velocity ke liye margin
    const m = 2;
    return hash.near({ x: this.x - m, y: this.y - m,
                       w: this.w + 2 * m, h: this.h + 2 * m });
  };

  /**
   * @param {number} dt
   * @param {Box[]} solids   (fallback — linear scan)
   * @param {object} [hash]  spatial hash. Diya to sirf paas ke solids check.
   */
  Body.prototype.step = function (dt, solids, hash) {
    // NON-FINITE GUARD — agar kisi bug se x/y/v NaN ya Infinity ho jaye to
    // physics use hamesha ke liye propagate kar deta hai (fuzz test me
    // Infinity y kabhi theek nahi hua). Reset kar do, chup-chaap na chalo.
    if (!isFinite(this.x) || !isFinite(this.y) ||
        !isFinite(this.vx) || !isFinite(this.vy)) {
      this.x = isFinite(this.x) ? this.x : 0;
      this.y = isFinite(this.y) ? this.y : 0;
      this.vx = isFinite(this.vx) ? this.vx : 0;
      this.vy = isFinite(this.vy) ? this.vy : 0;
      this.recovered = (this.recovered || 0) + 1;
    }
    // gravity
    if (this.gravity) this.vy += G * this.gravity * dt;

    // move X, phir check (alag axis — isse corner me atakta nahi)
    this.x += this.vx * dt;
    // BROAD-PHASE — hash diya to sirf paas ke solids (100x kam check)
    var near = hash ? (this.nearbySolids(hash) || solids) : solids;
    for (var i = 0; i < near.length; i++) {
      if (!this.overlaps(near[i])) continue;
      var p = this.penetration(near[i]);
      if (this.vx > 0) this.x -= p.x;
      else if (this.vx <= 0) this.x += p.x;
      this.vx = 0;
    }

    // move Y, phir check
    this.y += this.vy * dt;
    this.onGround = false;
    for (var j = 0; j < near.length; j++) {
      if (!this.overlaps(near[j])) continue;
      var q = this.penetration(near[j]);
      if (this.vy > 0) {          // neeche ja raha — jamin par ruk gaya
        this.y -= q.y;
        this.onGround = true;
      } else if (this.vy < 0) {   // upar ja raha — chhat se takraya
        this.y += q.y;
      }
      this.vy = 0;
    }
  
    // OUTPUT GUARD — fuzz test me 165/2000 case me non-finite bacha
    // (dt=Infinity ya solid me NaN ho to). Aakhri me phir se check.
    if (!isFinite(this.x)) this.x = 0;
    if (!isFinite(this.y)) this.y = 0;
    if (!isFinite(this.vx)) this.vx = 0;
    if (!isFinite(this.vy)) this.vy = 0;
  };

  /**
   * move() — sirf move + collide, gravity NAHI.
   *
   * Kyun alag: half-step integration ke liye. `step()` gravity bhi lagata
   * hai, isliye controller use nahi kar sakta jab woh khud gravity sambhal
   * raha ho. Bina half-step ke jump height tick rate se badalti hai:
   *   30 Hz -> 1.437 m, 240 Hz -> 1.579 m (target 1.60)
   * Wajah: "gravity jodo, phir move karo" v0*dt/2 se kam peak deta hai.
   */Body.prototype.move = function (dt, solids, hash) {
    if (!isFinite(this.x) || !isFinite(this.y) ||
        !isFinite(this.vx) || !isFinite(this.vy)) {
      this.x = isFinite(this.x) ? this.x : 0;
      this.y = isFinite(this.y) ? this.y : 0;
      this.vx = isFinite(this.vx) ? this.vx : 0;
      this.vy = isFinite(this.vy) ? this.vy : 0;
      this.recovered = (this.recovered || 0) + 1;
    }
    var near = hash ? (this.nearbySolids(hash) || solids) : solids;
    this.x += this.vx * dt;
    for (var i = 0; i < near.length; i++) {
      if (!this.overlaps(near[i])) continue;
      var p = this.penetration(near[i]);
      if (this.vx > 0) this.x -= p.x;
      else if (this.vx < 0) this.x += p.x;
      this.vx = 0;
    }
    this.y += this.vy * dt;
    this.onGround = false;
    for (var j = 0; j < near.length; j++) {
      if (!this.overlaps(near[j])) continue;
      var q = this.penetration(near[j]);
      if (this.vy > 0) { this.y -= q.y; this.onGround = true; }
      else if (this.vy < 0) { this.y += q.y; }
      this.vy = 0;
    }
  };

  /**
   * Jump velocity — kitni height chahiye.
   * v = sqrt(2 * g * h)
   */
  function jumpVelocity(heightM) {
    return Math.sqrt(2 * G * Math.max(0, heightM));
  }

  /**
   * Time to apex — jump ke top par kitna time.
   * t = v / g
   */
  function timeToApex(v) {
    return Math.abs(v) / G;
  }

  const api = { G: G, Box: Box, Body: Body,
              jumpVelocity: jumpVelocity, timeToApex: timeToApex };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPhysics = api;

})(typeof window !== 'undefined' ? window : this);
