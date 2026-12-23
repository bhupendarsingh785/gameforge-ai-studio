/**
 * pathfind.js — A* grid pathfinding.
 *
 * Kyun: dushman ko deewar ke aas-paas chalna hai, seedha nahi. BFS se
 * A* behtar hai kyunki goal ki taraf dekhta hai (heuristic).
 *
 * f(n) = g(n) + h(n)
 *   g = start se asli kharcha
 *   h = goal ka andaza (Manhattan — 4-direction) ya octile (8-direction)
 *
 * Grid: 0 = khula, 1 = deewar.
 */
(function (root) {
  'use strict';

  /** Binary heap — A* ka open set. Array sort se tez. */
  function Heap() { this.a = []; }
  Heap.prototype.push = function (node, f) {
    this.a.push({ node: node, f: f });
    var i = this.a.length - 1;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (this.a[p].f <= this.a[i].f) break;
      var t = this.a[p]; this.a[p] = this.a[i]; this.a[i] = t;
      i = p;
    }
  };
  Heap.prototype.pop = function () {
    var top = this.a[0];
    var last = this.a.pop();
    if (this.a.length) {
      this.a[0] = last;
      var i = 0, n = this.a.length;
      while (true) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < n && this.a[l].f < this.a[m].f) m = l;
        if (r < n && this.a[r].f < this.a[m].f) m = r;
        if (m === i) break;
        var t = this.a[m]; this.a[m] = this.a[i]; this.a[i] = t;
        i = m;
      }
    }
    return top;
  };
  Heap.prototype.size = function () { return this.a.length; };

  // BROWSER + NODE dono. Load-order par depend NAHI — GFUtil na mile
  // to yahin fallback.
  var __util = (typeof require !== 'undefined')
    ? require('../util.js')
    : (typeof window !== 'undefined' ? window.GFUtil : null);
  var key = (__util && __util.key) ? __util.key : function (x, y) { return x + ',' + y; };


  /**
   * A* — shortest path.
   * @param {number[][]} grid  rows of 0/1
   * @param {{x,y}} start
   * @param {{x,y}} goal
   * @param {object} opt {diagonal:bool, maxNodes:int}
   * @returns {Array<{x,y}>|null}  path (start chhod kar), ya null
   */
  function findPath(grid, start, goal, opt) {
    opt = opt || {};
    var diag = !!opt.diagonal;
    var maxNodes = opt.maxNodes || 20000;
    var H = grid.length;
    if (!H) return null;
    var W = grid[0].length;

    function walkable(x, y) {
      return x >= 0 && y >= 0 && x < W && y < H && grid[y][x] === 0;
    }
    if (!walkable(start.x, start.y) || !walkable(goal.x, goal.y)) return null;
    if (start.x === goal.x && start.y === goal.y) return [];

    // heuristic
    var D = 1, D2 = Math.SQRT2;
    function h(x, y) {
      var dx = Math.abs(x - goal.x), dy = Math.abs(y - goal.y);
      if (!diag) return D * (dx + dy);
      return D * (dx + dy) + (D2 - 2 * D) * Math.min(dx, dy);   // octile
    }

    var DIRS = diag
      ? [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],
         [1,1,D2],[1,-1,D2],[-1,1,D2],[-1,-1,D2]]
      : [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1]];

    var open = new Heap();
    var g = {}, came = {}, closed = {};
    var sk = key(start.x, start.y);
    g[sk] = 0;
    open.push(start, h(start.x, start.y));
    var visited = 0;

    while (open.size()) {
      var cur = open.pop().node;
      var ck = key(cur.x, cur.y);
      if (closed[ck]) continue;
      closed[ck] = 1;
      visited++;
      if (visited > maxNodes) return null;      // hadd — level bahut bada

      if (cur.x === goal.x && cur.y === goal.y) {
        // Path wapas banao.
        // BUG tha: `came[k]` ka parent push karte the — isliye START path me
        // aa jaata tha aur GOAL chhoot jaata tha. Ab current push karo.
        var path = [];
        var cur2 = { x: cur.x, y: cur.y };
        var k = ck;
        while (came[k] !== undefined) {
          path.push({ x: cur2.x, y: cur2.y });     // current, parent nahi
          cur2 = came[k];
          k = key(cur2.x, cur2.y);
        }
        path.reverse();
        return path;
      }

      for (var i = 0; i < DIRS.length; i++) {
        var nx = cur.x + DIRS[i][0], ny = cur.y + DIRS[i][1];
        if (!walkable(nx, ny)) continue;
        // diagonal par corner cut na karo (deewar ke andar se na nikle)
        if (diag && DIRS[i][0] && DIRS[i][1]) {
          if (!walkable(cur.x + DIRS[i][0], cur.y) ||
              !walkable(cur.x, cur.y + DIRS[i][1])) continue;
        }
        var nk = key(nx, ny);
        if (closed[nk]) continue;
        var ng = g[ck] + DIRS[i][2];
        if (g[nk] === undefined || ng < g[nk]) {
          g[nk] = ng;
          came[nk] = { x: cur.x, y: cur.y };
          open.push({ x: nx, y: ny }, ng + h(nx, ny));
        }
      }
    }
    return null;      // raasta nahi
  }

  var api = { findPath: findPath, Heap: Heap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFPath = api;

})(typeof window !== 'undefined' ? window : this);
