/**
 * spatial.js — spatial hash grid.
 *
 * Problem: 200 dushman, 500 goli -> 100,000 jodi check har frame. Bahut dheema.
 * Hal: grid me baanto. Sirf paas wale cells dekho -> ~O(1) per entity.
 *
 * Cell size kaise chuno: sabse badi cheez se bada. 0.5 m ki cheez ke liye
 * cell 1 m theek hai.
 */
(function (root) {
  'use strict';

  function SpatialHash(cell) {
    this.cell = cell || 1;
    this.map = new Map();       // "cx,cy" -> [items]
    this._stamp = 0;
  }

  SpatialHash.prototype._key = function (cx, cy) { return cx + ',' + cy; };

  SpatialHash.prototype._cells = function (b) {
    var c = this.cell;
    var x0 = Math.floor(b.x / c), x1 = Math.floor((b.x + b.w) / c);
    var y0 = Math.floor(b.y / c), y1 = Math.floor((b.y + b.h) / c);
    var out = [];
    for (var y = y0; y <= y1; y++)
      for (var x = x0; x <= x1; x++)
        out.push(x + ',' + y);
    return out;
  };

  /** Sab items daalo — har frame dobara banao (simple aur sahi). */
  SpatialHash.prototype.build = function (items) {
    this.map.clear();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var keys = this._cells(it);
      for (var k = 0; k < keys.length; k++) {
        var arr = this.map.get(keys[k]);
        if (!arr) { arr = []; this.map.set(keys[k], arr); }
        arr.push(it);
      }
    }
    return this;
  };

  /**
   * Box ke paas jo items hain — **de-duplicated**.
   *
   * BUG tha: ek item kai cells me hota hai (box cell boundary par ho to),
   * isliye woh result me 4 baar aa sakta tha. Test ne pakda (8 instead of 2).
   */
  SpatialHash.prototype.near = function (b) {
    var keys = this._cells(b);
    var seen = new Set();
    var out = [];
    for (var k = 0; k < keys.length; k++) {
      var arr = this.map.get(keys[k]);
      if (!arr) continue;
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        var id = it.__id;
        if (id !== undefined) {
          if (seen.has(id)) continue;
          seen.add(id);
        }
        out.push(it);
      }
    }
    return out;
  };

  /** Pair dhundo — callback sirf un jodiyon par jo takrate hain. */
  SpatialHash.prototype.eachPair = function (cb) {
    var seen = new Set();
    var self = this;
    this.map.forEach(function (arr) {
      for (var i = 0; i < arr.length; i++) {
        for (var j = i + 1; j < arr.length; j++) {
          var a = arr[i], b = arr[j];
          var id = (a.__id || 0) + ':' + (b.__id || 0);
          if (seen.has(id)) continue;
          seen.add(id);
          cb(a, b);
        }
      }
    });
  };

  var api = { SpatialHash: SpatialHash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFSpatial = api;

})(typeof window !== 'undefined' ? window : this);
