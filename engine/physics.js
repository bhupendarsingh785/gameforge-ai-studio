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

  var G = 9.81;                 // m/s^2 — asli gravity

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
    return this.x < o.x + o.w && this.x + this.w > o.x &&
           this.y < o.y + o.h && this.y + this.h > o.y;
  };

  /** Kitna andar ghusa — dono axis par. Resolution ke liye. */
  Box.prototype.penetration = function (o) {
    var dx = Math.min(this.right() - o.x, o.right() - this.x);
    var dy = Math.min(this.bottom() - o.y, o.bottom() - this.y);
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
  Body.prototype.step = function (dt, solids) {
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
    for (var i = 0; i < solids.length; i++) {
      if (!this.overlaps(solids[i])) continue;
      var p = this.penetration(solids[i]);
      if (this.vx > 0) this.x -= p.x;
      else if (this.vx < 0) this.x += p.x;
      this.vx = 0;
    }

    // move Y, phir check
    this.y += this.vy * dt;
    this.onGround = false;
    for (var j = 0; j < solids.length; j++) {
      if (!this.overlaps(solids[j])) continue;
      var q = this.penetration(solids[j]);
      if (this.vy > 0) {          // neeche ja raha — jamin par ruk gaya
        this.y -= q.y;
        this.onGround = true;
      } else if (this.vy < 0) {   // upar ja raha — chhat se takraya
        this.y += q.y;
      }
      this.vy = 0;
    }
  };

  /**
   * move() — sirf move + collide, gravity NAHI.
   *
   * Kyun alag: half-step integration ke liye. `step()` gravity bhi lagata
   * hai, isliye controller use nahi kar sakta jab woh khud gravity sambhal
   * raha ho. Bina half-step ke jump height tick rate se badalti hai:
   *   30 Hz -> 1.437 m, 240 Hz -> 1.579 m (target 1.60)
   * Wajah: "gravity jodo, phir move karo" v0*dt/2 se kam peak deta hai.
   */
  Body.prototype.move = function (dt, solids) {
    if (!isFinite(this.x) || !isFinite(this.y) ||
        !isFinite(this.vx) || !isFinite(this.vy)) {
      this.x = isFinite(this.x) ? this.x : 0;
      this.y = isFinite(this.y) ? this.y : 0;
      this.vx = isFinite(this.vx) ? this.vx : 0;
      this.vy = isFinite(this.vy) ? this.vy : 0;
      this.recovered = (this.recovered || 0) + 1;
    }
    this.x += this.vx * dt;
    for (var i = 0; i < solids.length; i++) {
      if (!this.overlaps(solids[i])) continue;
      var p = this.penetration(solids[i]);
      if (this.vx > 0) this.x -= p.x;
      else if (this.vx < 0) this.x += p.x;
      this.vx = 0;
    }
    this.y += this.vy * dt;
    this.onGround = false;
    for (var j = 0; j < solids.length; j++) {
      if (!this.overlaps(solids[j])) continue;
      var q = this.penetration(solids[j]);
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

  var api = { G: G, Box: Box, Body: Body,
              jumpVelocity: jumpVelocity, timeToApex: timeToApex };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPhysics = api;

})(typeof window !== 'undefined' ? window : this);
