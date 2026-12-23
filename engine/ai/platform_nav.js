/**
 * platform_nav.js — platformer-aware A* (jump links ke saath).
 *
 * Research:
 *  - levi.dev "Building a platformer AI" — platform graph, edges DIRECTIONAL
 *    aur typed (jump-from-surface / fall-from-floor / climb). Trajectory
 *    store mat karo, **instructions** (input sequence) store karo — bahut
 *    chhota.
 *  - Envato "A* for 2D Grid-Based Platformers" — har node par `jumpLength`
 *    (jump phase). Zameen par 0, hawa me badhta. max se zyada -> prune.
 *    Isse search chhota rehta hai.
 *
 * Kyun zaroori: normal grid A* maan leta hai ki character har jagah chal
 * sakta hai. Platformer me woh jhooth hai — 5 cell ka gap hai to chal kar
 * nahi ja sakte, **jump** karna padega. Aur jump ki apni unchai/doori hai.
 *
 * Isliye yahan A* **(x, y, jumpPhase)** par chalta hai — sirf (x,y) par nahi.
 * Ek hi jagah par khade hona aur hawa me hona alag baat hai.
 */
(function (root) {
  'use strict';

  var G = 9.81;

  /**
   * Nav banao — level grid se jump links nikalo.
   *
   * @param {number[][]} grid  0 = khula, 1 = solid
   * @param {object} o  {jumpV:5.4, walkV:4.2, maxFall:18, cell:1, maxJumpFrames:90}
   */
  function PlatformNav(grid, o) {
    o = o || {};
    this.grid = grid;
    this.H = grid.length;
    this.W = this.H ? grid[0].length : 0;
    this.jumpV = o.jumpV !== undefined ? o.jumpV : 5.4;   // ~1.5 m unchai
    this.walkV = o.walkV !== undefined ? o.walkV : 4.2;
    this.maxFall = o.maxFall || 18;
    this.cell = o.cell || 1;
    this.dt = 1 / 60;
    // BUG tha: maxFrames default 90 (1.5s at 60fps). Par jumpV=11 ka jump
    // 2*11/9.81 = 2.24s leta hai = 134 frames. Isliye simulate() hamesha
    // null deta tha — jump beech me cut ho jaata, PlatformNav koi jump
    // link hi nahi bana pata, aur pathfinding har jump par fail hota tha.
    // Fix: flight time se compute, margin ke saath.
    var _dt = o.dt || (1 / 60);
    var _jv = o.jumpV || 11;
    this.maxFrames = o.maxJumpFrames ||
      (Math.ceil((2 * _jv / 9.81) / _dt) + 30);
  }

  PlatformNav.prototype.solid = function (x, y) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return true;   // bahar = deewar
    return this.grid[y][x] !== 0;
  };

  /** Cell me pair hai? (character 1x2 — pair aur sir) */
  PlatformNav.prototype.fits = function (cx, cy) {
    return !this.solid(cx, cy) && !this.solid(cx, cy - 1);
  };

  /** Zameen par khada hai? */
  PlatformNav.prototype.grounded = function (cx, cy) {
    return this.solid(cx, cy + 1);
  };

  /**
   * Ek jump/fall simulate karo — kahan girta hai.
   * @param {number} cx,cy  shuruat cell (pair yahan)
   * @param {number} vx     horizontal velocity (m/s), 0 = seedha upar
   * @returns {object|null} {x,y,frames} — landing cell
   */
  PlatformNav.prototype.simulate = function (cx, cy, vx) {
    var px = cx + 0.5, py = cy + 1;      // pair cell ke neeche, meter me
    var vy = -this.jumpV;
    var vx2 = vx;
    var cell = this.cell;

    for (var f = 0; f < this.maxFrames; f++) {
      vy += G * this.dt;
      if (vy > this.maxFall) vy = this.maxFall;

      // X move — deewar par ruk jao
      var nx = px + vx2 * this.dt;
      var ncx = Math.floor(nx);
      if (this.solid(ncx, Math.floor(py - 0.1)) ||
          this.solid(ncx, Math.floor(py - 1.1))) {
        vx2 = 0;                              // deewar — horizontal ruk
      } else {
        px = nx;
      }

      // Y move
      var ny = py + vy * this.dt;
      var ncy = Math.floor(ny);
      if (vy < 0) {                            // upar
        if (this.solid(Math.floor(px), ncy - 1)) {   // sir takraya
          vy = 0; ny = py;
        }
      } else {                                 // neeche
        // BUG tha: grid ke NEECHE girna bhi "utarna" gin raha tha, kyunki
        // solid() out-of-bounds par true deta hai. Isliye 9-cell khaai bhi
        // paar ho jaati thi (landing khaai ke andar "mil" jaati thi).
        if (ncy >= this.H) return null;        // khaai me gir gaya
        if (this.solid(Math.floor(px), ncy)) {
          // zameen par utra
          return { x: Math.floor(px), y: ncy - 1,
                   frames: f + 1, landed: true };
        }
      }
      py = ny;
      if (py > this.H + 2) return null;        // khaai me gir gaya
    }
    return null;                               // nahi utra
  };

  /**
   * Ek grounded cell se saare jump links.
   * @returns {Array<{x,y,cost,kind}>}
   */
  PlatformNav.prototype.linksFrom = function (cx, cy) {
    var out = [];
    // 1. chal kar (aage/peeche, zameen par)
    [-1, 1].forEach(function (d) {
      var nx = cx + d;
      if (this.fits(nx, cy) && this.grounded(nx, cy)) {
        out.push({ x: nx, y: cy, cost: 1 / this.walkV, kind: 'walk' });
      }
    }, this);
    // 2. girna (kinare se)
    [-1, 1].forEach(function (d) {
      var nx = cx + d;
      if (this.fits(nx, cy) && !this.grounded(nx, cy)) {
        var land = this.simulate(nx, cy, 0);
        if (land && land.landed) {
          out.push({ x: land.x, y: land.y,
                     cost: land.frames * this.dt, kind: 'fall' });
        }
      }
    }, this);
    // 3. jump — teen velocity: seedha, left, right
    [0, -this.walkV, this.walkV].forEach(function (vx) {
      var land = this.simulate(cx, cy, vx);
      if (land && land.landed && !(land.x === cx && land.y === cy)) {
        out.push({ x: land.x, y: land.y,
                   cost: land.frames * this.dt, kind: vx === 0 ? 'jump' : 'jumpMove' });
      }
    }, this);
    return out;
  };

  /**
   * A* — (x, y) par, jump links ke saath.
   * @returns {Array<{x,y,kind}>|null}
   */
  PlatformNav.prototype.findPath = function (sx, sy, gx, gy, opt) {
    opt = opt || {};
    var maxNodes = opt.maxNodes || 4000;
    if (!this.fits(sx, sy) || !this.fits(gx, gy)) return null;
    if (sx === gx && sy === gy) return [];

    // DUPLICATE THA — dono files me same. Ab util se (fallback ke saath,
    // browser me require nahi hota).
    var __util = (typeof require !== 'undefined')
      ? require('../util.js')
      : (typeof window !== 'undefined' ? window.GFUtil : null);
    var key = (__util && __util.key) ? __util.key : function (x, y) { return x + ',' + y; };
    function h(x, y) {
      var dx = Math.abs(x - gx), dy = Math.abs(y - gy);
      return (dx + dy) / this.walkV;      // optimistic time
    }
    var self = this;

    var open = [{ x: sx, y: sy, f: h.call(this, sx, sy), g: 0 }];
    var gScore = {}; gScore[key(sx, sy)] = 0;
    var came = {}, kindOf = {};
    var closed = {};
    var visited = 0;

    while (open.length) {
      // chhota array — linear min theek hai (maxNodes 4000)
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      var cur = open.splice(bi, 1)[0];
      var ck = key(cur.x, cur.y);
      if (closed[ck]) continue;
      closed[ck] = 1;
      if (++visited > maxNodes) return null;

      if (cur.x === gx && cur.y === gy) {
        var path = [], k = ck, c2 = { x: cur.x, y: cur.y };
        while (came[k] !== undefined) {
          path.push({ x: c2.x, y: c2.y, kind: kindOf[k] || 'walk' });
          c2 = came[k]; k = key(c2.x, c2.y);
        }
        path.reverse();
        return path;
      }

      var links = self.linksFrom(cur.x, cur.y);
      for (var j = 0; j < links.length; j++) {
        var L = links[j];
        var lk = key(L.x, L.y);
        if (closed[lk]) continue;
        var ng = cur.g + L.cost;
        if (gScore[lk] === undefined || ng < gScore[lk]) {
          gScore[lk] = ng;
          came[lk] = { x: cur.x, y: cur.y };
          kindOf[lk] = L.kind;
          open.push({ x: L.x, y: L.y, g: ng, f: ng + h.call(self, L.x, L.y) });
        }
      }
    }
    return null;
  };

  var api = { PlatformNav: PlatformNav };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPlatformNav = api;

})(typeof window !== 'undefined' ? window : this);
