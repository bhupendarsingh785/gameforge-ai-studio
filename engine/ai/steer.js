/**
 * steer.js — steering behaviours (Reynolds) — path following.
 *
 * Research (Reynolds, "Steering Behaviors For Autonomous Characters", GDC 99):
 *   seek:   desired = normalize(target - pos) * maxSpeed
 *           steering = desired - velocity
 *   arrive: paas aate hi speed ghati hai — warna target ke aage nikal jaata
 *   path:   "tube" — spine + radius. Point "mil gaya" jab radius ke andar ho.
 *
 * Sabse zaroori sabak (WPI IMGD 4000 + Envato):
 *   Radius ke bina character point ke **aas-paas gol ghoomta** rehta hai,
 *   kyunki woh exactly point par pahunchna chahta hai. Radius se woh
 *   "kaafi paas" par agla point le leta hai — motion smooth ho jaata hai.
 *
 * Smoothing (Robin Green, Sony): heading ko velocity se alag rakho aur
 * kuch ticks ka average lo — warna seek aur avoid aapas me ladte hain
 * aur "judder" (kamban) hoti hai.
 */
(function (root) {
  'use strict';

  function len(x, y) { return Math.sqrt(x * x + y * y); }

  /** Seek — seedha target ki taraf. Overshoot karta hai. */
  function seek(pos, vel, target, maxSpeed) {
    var dx = target.x - pos.x, dy = target.y - pos.y;
    var d = len(dx, dy);
    if (d < 1e-9) return { x: 0, y: 0 };
    var dvx = (dx / d) * maxSpeed, dvy = (dy / d) * maxSpeed;
    return { x: dvx - vel.x, y: dvy - vel.y };
  }

  /**
   * Arrive — paas aate hi dheema. `slowRadius` ke andar speed ghatti hai.
   * Isse target ke aage nahi nikalta, aur ruk jaata hai.
   */
  function arrive(pos, vel, target, maxSpeed, slowRadius) {
    var dx = target.x - pos.x, dy = target.y - pos.y;
    var d = len(dx, dy);
    if (d < 1e-9) return { x: -vel.x, y: -vel.y };     // ruk jao
    slowRadius = slowRadius || maxSpeed;
    var speed = maxSpeed;
    if (d < slowRadius) speed = maxSpeed * (d / slowRadius);   // ramp down
    var dvx = (dx / d) * speed, dvy = (dy / d) * speed;
    return { x: dvx - vel.x, y: dvy - vel.y };
  }

  /**
   * Path follower — A* ke waypoints par chalna.
   *
   * @param {object} o {radius:0.6, maxSpeed:2, slowRadius:1}
   */
  function PathFollower(o) {
    o = o || {};
    this.radius = o.radius !== undefined ? o.radius : 0.6;
    this.maxSpeed = o.maxSpeed || 2;
    this.slowRadius = o.slowRadius || 1.0;
    this.path = [];
    this.i = 0;
    this.done = true;
    this.heading = 0;          // smooth heading
    this._hbuf = [];           // heading history — smoothing
    this._hbufMax = o.smoothTicks || 4;
  }

  PathFollower.prototype.setPath = function (path) {
    this.path = path || [];
    this.i = 0;
    this.done = this.path.length === 0;
  };

  /** Waypoint ke centre me badlo (grid cell -> meter). */
  PathFollower.prototype.current = function (cell) {
    if (this.done || this.i >= this.path.length) return null;
    const c = this.path[this.i];
    return { x: (c.x + 0.5) * (cell || 1), y: (c.y + 0.5) * (cell || 1) };
  };

  /**
   * Ek step ka velocity do.
   * @returns {{vx:number, vy:number, done:boolean}}
   */
  PathFollower.prototype.step = function (pos, vel, dt, cell) {
    if (this.done) return { vx: 0, vy: 0, done: true };
    var t = this.current(cell);
    if (!t) { this.done = true; return { vx: 0, vy: 0, done: true }; }

    var dx = t.x - pos.x, dy = t.y - pos.y;
    var d = len(dx, dy);

    // RADIUS — "kaafi paas" par agla waypoint. Isse gol ghoomna band.
    if (d < this.radius) {
      this.i++;
      if (this.i >= this.path.length) {
        this.done = true;
        return { vx: 0, vy: 0, done: true };
      }
      t = this.current(cell);
      dx = t.x - pos.x; dy = t.y - pos.y; d = len(dx, dy);
      if (d < 1e-9) return { vx: 0, vy: 0, done: false };
    }

    const last = (this.i === this.path.length - 1);
    var speed = this.maxSpeed;
    if (last && d < this.slowRadius) speed = this.maxSpeed * (d / this.slowRadius);

    const vx = (dx / d) * speed, vy = (dy / d) * speed;

    // SMOOTHING — heading ko average karo, warna judder
    const h = Math.atan2(vy, vx);
    this._hbuf.push(h);
    if (this._hbuf.length > this._hbufMax) this._hbuf.shift();
    var sx = 0, sy = 0;
    for (var k = 0; k < this._hbuf.length; k++) {
      sx += Math.cos(this._hbuf[k]);
      sy += Math.sin(this._hbuf[k]);
    }
    this.heading = Math.atan2(sy, sx);
    const sp = len(vx, vy);
    return { vx: Math.cos(this.heading) * sp, vy: Math.sin(this.heading) * sp,
             done: false };
  };

  const api = { seek: seek, arrive: arrive, PathFollower: PathFollower, len: len };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFSteer = api;

})(typeof window !== 'undefined' ? window : this);
