/**
 * ecs.js — Entity Component System.
 *
 * Kyun ECS: har cheez ek object me daalne se (player.speed, player.hp,
 * player.anim...) code dheere hote jaate hain aur test mushkil. ECS me
 * data aur behaviour alag — isliye:
 *   - naya entity banana = id + components (O(1))
 *   - system sirf apne components wale entities dekhta hai
 *   - test me ek system akela chalta hai
 *
 * Layout: archetype-free, sparse-set style. Chhote game ke liye kaafi tez.
 */
(function (root) {
  'use strict';

  // BUG tha: `nextId` module-level tha, isliye naya World bhi pichhle World
  // ke baad se ginti karta tha (pehla entity 1 nahi, 21 hota tha).
  // Replay/save ke liye ID **stable** chahiye — do run same ID paayein.
  // Fix: counter World ka apna, aur `seed` se shuru.
  function World(startId) {
    this._nextId = startId || 1;
    this.entities = new Set();
    this.comp = {};            // compName -> Map(entityId -> data)
    this.systems = [];
    this._qcache = {};
  }

  /** Naya entity. @returns {number} id */
  World.prototype.create = function () {
    const id = this._nextId++;
    this.entities.add(id);
    return id;
  };

  /** ID counter reset — replay/save ke liye. */
  World.prototype.resetIds = function (startId) {
    this._nextId = startId || 1;
    return this;
  };

  /** Entity hatao — sab components saaf. */
  World.prototype.destroy = function (id) {
    this.entities.delete(id);
    for (var k in this.comp) this.comp[k].delete(id);
    // BUG tha: _qcache clear nahi hota tha -> destroy ke baad query purana
    // result deta tha. Test ne pakda (3 instead of 2).
    this._qcache = {};
  };

  /** Component do. */
  World.prototype.add = function (id, name, data) {
    if (!this.comp[name]) this.comp[name] = new Map();
    this.comp[name].set(id, data || {});
    this._qcache = {};        // query cache invalid
    return data;
  };

  World.prototype.get = function (id, name) {
    var m = this.comp[name];
    return m ? m.get(id) : undefined;
  };

  World.prototype.has = function (id, name) {
    var m = this.comp[name];
    return !!(m && m.has(id));
  };

  World.prototype.remove = function (id, name) {
    var m = this.comp[name];
    if (m) m.delete(id);
    this._qcache = {};
  };

  /**
   * Query — jin entities par ye SAB components hain.
   * Cache: same query dobara -> wahi array (jab tak world badle na).
   */
  World.prototype.query = function (names) {
    const key = names.join(',');
    if (this._qcache[key]) return this._qcache[key];
    const sets = names.map(function (n) {
      return this.comp[n] || new Map();
    }, this);
    // sabse chhoti set se shuru — tez
    sets.sort(function (a, b) { return a.size - b.size; });
    const out = [];
    const base = sets[0];
    if (!base || base.size === 0) { this._qcache[key] = out; return out; }
    base.forEach(function (_, id) {
      for (var i = 1; i < sets.length; i++) {
        if (!sets[i].has(id)) return;
      }
      out.push(id);
    });
    this._qcache[key] = out;
    return out;
  };

  /** System — function(world, dt). */
  World.prototype.system = function (fn) { this.systems.push(fn); return this; };

  World.prototype.update = function (dt) {
    for (var i = 0; i < this.systems.length; i++) {
      this.systems[i](this, dt);
    }
  };

  const api = { World: World };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFECS = api;

})(typeof window !== 'undefined' ? window : this);
