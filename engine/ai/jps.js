/**
 * jps.js — Jump Point Search (8-directional). A* se tez.
 *
 * ## Research
 *
 * **Harabor & Grastien, IJCAI 2011** — "Online Graph Pruning for
 * Pathfinding on Grid Maps". Best-first search ka peer-reviewed paper.
 *
 * ## ASLI SABAK — JPS-4 kaam nahi karta
 *
 * Maine pehle 4-directional JPS likha. Open grid par **path hi nahi mila**:
 * start (0,0) se right/down jump karo — koi forced neighbor nahi, koi goal
 * nahi, edge par null. **4-dir me JPS ka koi pruning benefit nahi hai**
 * kyunki har node par turn ho sakta hai — woh A* jaisa hi ho jaata hai.
 *
 * **Original JPS 8-directional hai.** Diagonal jump hi asli pruning deta
 * hai. Isliye ab 8-dir likha.
 *
 * ## Idea
 *
 * A* har khuli node expand karta hai. Uniform-cost grid par bahut saari
 * nodes bekaar hain — seedha chalte rehne ka raasta pehle se pata hai.
 *
 * JPS un "boring" nodes ko skip karta hai. Sirf wahan rukta hai jahan:
 *   1. **Forced neighbor** — deewar ki wajah se naya raasta khulta hai
 *   2. **Goal** mil jaye
 *   3. Diagonal par: us direction me aage koi jump point ho
 *
 * ## Heuristic
 *
 * Octile distance — 8-dir ke liye admissible:
 *   h = (dx + dy) + (sqrt(2) - 2) * min(dx, dy)
 */
(function (root) {
  'use strict';

  const SQRT2 = Math.SQRT2;

  function findPath(grid, start, goal, opt) {
    opt = opt || {};
    const maxNodes = opt.maxNodes === undefined ? 20000 : opt.maxNodes;
    const H = grid.length, W = grid[0] ? grid[0].length : 0;
    if (!W || !H) return null;

    function blocked(x, y) {
      if (x < 0 || y < 0 || x >= W || y >= H) return true;
      return grid[y][x] === 1;
    }
    function walkable(x, y) { return !blocked(x, y); }
    function key(x, y) { return y * W + x; }
    function octile(x, y) {
      const dx = Math.abs(x - goal.x), dy = Math.abs(y - goal.y);
      return (dx + dy) + (SQRT2 - 2) * Math.min(dx, dy);
    }

    if (blocked(start.x, start.y) || blocked(goal.x, goal.y)) return null;
    if (start.x === goal.x && start.y === goal.y) return [];

    // ── heap ────────────────────────────────────────────────────────
    const heap = [];
    function push(n) {
      heap.push(n);
      var i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= heap[i].f) break;
        var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p;
      }
    }
    function pop() {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        var i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1, s = i;
          if (l < heap.length && heap[l].f < heap[s].f) s = l;
          if (r < heap.length && heap[r].f < heap[s].f) s = r;
          if (s === i) break;
          var t = heap[s]; heap[s] = heap[i]; heap[i] = t; i = s;
        }
      }
      return top;
    }

    /**
     * Diagonal jump ka helper — (x,y) par aa kar kya koi straight
     * direction me jump point hai? Agar haan to yahi jump point hai.
     */
    function jumpX(x, y, dx) {
      if (!walkable(x + dx, y)) return null;
      return { x: x + dx, y: y };
    }
    function jumpY(x, y, dy) {
      if (!walkable(x, y + dy)) return null;
      return { x: x, y: y + dy };
    }

    /**
     * JUMP — (x,y) se direction (dx,dy) me.
     * @returns {{x,y}|null}
     */
    function jump(x, y, dx, dy) {
      var cx = x + dx, cy = y + dy;
      if (blocked(cx, cy)) return null;
      if (cx === goal.x && cy === goal.y) return { x: cx, y: cy };

      // ── DIAGONAL ────────────────────────────────────────────────
      if (dx !== 0 && dy !== 0) {
        // diagonal ke dono component me jump point hai?
        // (standard JPS: diagonal par ruk jao agar koi straight jump point ho)
        const jx = jumpStraight(cx, cy, dx, 0);
        if (jx) return { x: cx, y: cy };
        const jy = jumpStraight(cx, cy, 0, dy);
        if (jy) return { x: cx, y: cy };
        return jump(cx, cy, dx, dy);
      }

      // ── STRAIGHT ────────────────────────────────────────────────
      // Forced neighbor?
      if (dx !== 0) {
        // horizontal — upar/neeche deewar?
        if (blocked(cx, cy - 1) && walkable(cx - dx, cy - 1)) return { x: cx, y: cy };
        if (blocked(cx, cy + 1) && walkable(cx - dx, cy + 1)) return { x: cx, y: cy };
      } else {
        if (blocked(cx - 1, cy) && walkable(cx - 1, cy - dy)) return { x: cx, y: cy };
        if (blocked(cx + 1, cy) && walkable(cx + 1, cy - dy)) return { x: cx, y: cy };
      }
      return jump(cx, cy, dx, dy);
    }

    /**
     * Straight jump — sirf ek direction me, jump point dhoondho.
     * Diagonal jump isse use karta hai.
     */
    function jumpStraight(x, y, dx, dy) {
      var cx = x + dx, cy = y + dy;
      if (blocked(cx, cy)) return null;
      if (cx === goal.x && cy === goal.y) return { x: cx, y: cy };
      if (dx !== 0) {
        if (blocked(cx, cy - 1) && walkable(cx - dx, cy - 1)) return { x: cx, y: cy };
        if (blocked(cx, cy + 1) && walkable(cx - dx, cy + 1)) return { x: cx, y: cy };
      } else {
        if (blocked(cx - 1, cy) && walkable(cx - 1, cy - dy)) return { x: cx, y: cy };
        if (blocked(cx + 1, cy) && walkable(cx + 1, cy - dy)) return { x: cx, y: cy };
      }
      return jumpStraight(cx, cy, dx, dy);
    }

    // ── successors ─────────────────────────────────────────────────
    function successors(node, from) {
      const out = [];
      const pdx = from ? Math.sign(node.x - from.x) : 0;
      const pdy = from ? Math.sign(node.y - from.y) : 0;

      if (pdx === 0 && pdy === 0) {
        // start — sab 8 direction
        const ALL = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        for (var i = 0; i < ALL.length; i++) {
          const j = jump(node.x, node.y, ALL[i][0], ALL[i][1]);
          if (j) out.push({ jp: j, dx: ALL[i][0], dy: ALL[i][1] });
        }
        return out;
      }

      if (pdx !== 0 && pdy !== 0) {
        // diagonal se aaye
        const cand = [[pdx,0],[0,pdy],[pdx,pdy]];
        // agar straight blocked hai to diagonal skip
        if (walkable(node.x + pdx, node.y)) cand.push([pdx, 0]);
        if (walkable(node.x, node.y + pdy)) cand.push([0, pdy]);
        for (var k = 0; k < cand.length; k++) {
          const j2 = jump(node.x, node.y, cand[k][0], cand[k][1]);
          if (j2) out.push({ jp: j2, dx: cand[k][0], dy: cand[k][1] });
        }
        return out;
      }

      // straight se aaye
      const dirs = [[pdx, pdy]];
      if (pdx !== 0) {
        if (blocked(node.x, node.y - 1) && walkable(node.x + pdx, node.y - 1))
          dirs.push([pdx, -1]);
        if (blocked(node.x, node.y + 1) && walkable(node.x + pdx, node.y + 1))
          dirs.push([pdx, 1]);
      } else {
        if (blocked(node.x - 1, node.y) && walkable(node.x - 1, node.y + pdy))
          dirs.push([-1, pdy]);
        if (blocked(node.x + 1, node.y) && walkable(node.x + 1, node.y + pdy))
          dirs.push([1, pdy]);
      }
      for (var m = 0; m < dirs.length; m++) {
        const j3 = jump(node.x, node.y, dirs[m][0], dirs[m][1]);
        if (j3) out.push({ jp: j3, dx: dirs[m][0], dy: dirs[m][1] });
      }
      return out;
    }

    // ── search ─────────────────────────────────────────────────────
    const startNode = { x: start.x, y: start.y, g: 0, f: octile(start.x, start.y), parent: null };
    push(startNode);
    const closed = {};
    var expanded = 0;

    while (heap.length && expanded < maxNodes) {
      const cur = pop();
      const ck = key(cur.x, cur.y);
      if (closed[ck]) continue;
      closed[ck] = true;
      expanded++;

      if (cur.x === goal.x && cur.y === goal.y) {
        // reconstruct
        const pts = [], n = cur, guard = 0;
        while (n && guard++ < 100000) { pts.push({ x: n.x, y: n.y }); n = n.parent; }
        pts.reverse();
        // jump points ke beech cells bharo
        const full = [];
        for (var s = 0; s < pts.length; s++) {
          if (s === 0) { full.push(pts[0]); continue; }
          const a = pts[s - 1], b = pts[s];
          const sx = Math.sign(b.x - a.x), sy = Math.sign(b.y - a.y);
          var cx2 = a.x, cy2 = a.y;
          while (cx2 !== b.x || cy2 !== b.y) {
            cx2 += sx; cy2 += sy;
            full.push({ x: cx2, y: cy2 });
          }
        }
        return full;
      }

      const succ = successors(cur, cur.parent);
      for (var i2 = 0; i2 < succ.length; i2++) {
        const jp = succ[i2].jp;
        const jk = key(jp.x, jp.y);
        if (closed[jk]) continue;
        const step = (succ[i2].dx !== 0 && succ[i2].dy !== 0) ? SQRT2 : 1;
        const ng = cur.g + step * (Math.abs(jp.x - cur.x) + Math.abs(jp.y - cur.y));
        push({ x: jp.x, y: jp.y, g: ng, f: ng + octile(jp.x, jp.y), parent: cur });
      }
    }
    return null;
  }

  const api = { findPath: findPath };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFJPS = api;

})(typeof window !== 'undefined' ? window : this);
