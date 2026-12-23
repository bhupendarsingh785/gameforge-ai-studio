/**
 * anim.js — animation clips (frame-based) + state machine.
 *
 * Kyun alag system: sprite.js drawing karta hai, anim.js batata hai
 * "ab kaun sa frame". Alag rakhne se:
 *   - ek hi sprite par kai clip (idle, walk, jump, attack)
 *   - transition saaf (walk -> jump -> land)
 *   - test ho sakta hai (frame number bina canvas ke)
 *
 * Clip = {frames:[{dur, ...}], loop:bool}
 *   dur = us frame ka time, seconds
 */
(function (root) {
  'use strict';

  function Clip(name, frames, loop) {
    this.name = name;
    this.frames = frames;
    this.loop = loop !== undefined ? loop : true;
    this.total = frames.reduce(function (a, f) { return a + f.dur; }, 0);
  }

  /** Time se frame number — bina loop ke bhi sahi. */
  Clip.prototype.frameAt = function (t) {
    if (this.total <= 0) return 0;
    if (!this.loop) {
      if (t >= this.total) return this.frames.length - 1;
    } else {
      t = t % this.total;
    }
    var acc = 0;
    for (var i = 0; i < this.frames.length; i++) {
      acc += this.frames[i].dur;
      if (t < acc) return i;
    }
    return this.frames.length - 1;
  };

  Clip.prototype.done = function (t) {
    return !this.loop && t >= this.total;
  };

  /** Animator — ek entity ka animation state. */
  function Animator(clips, initial) {
    this.clips = clips;
    this.current = initial || Object.keys(clips)[0];
    this.time = 0;
    this.speed = 1;
  }

  /** Clip badlo — time reset. Same clip par kuch nahi hota. */
  Animator.prototype.play = function (name, restart) {
    if (!this.clips[name]) return false;
    if (name === this.current && !restart) return false;
    this.current = name;
    this.time = 0;
    return true;
  };

  Animator.prototype.update = function (dt) {
    this.time += dt * this.speed;
    var c = this.clips[this.current];
    // non-loop khatam -> idle par wapas
    if (c && !c.loop && c.done(this.time)) {
      if (this.clips.idle) this.play('idle');
    }
  };

  Animator.prototype.frame = function () {
    var c = this.clips[this.current];
    return c ? c.frameAt(this.time) : 0;
  };

  /** Player ka standard set — insan ke asli timing se. */
  function playerClips() {
    return {
      idle: new Clip('idle', [{ dur: 1.2 }], true),
      // walk: 2 frame, 0.26s per step = 4.6 step/s ~ tez chalna
      walk: new Clip('walk', [{ dur: 0.26 }, { dur: 0.26 }], true),
      // jump: 3 frame, total 0.5s (apex ~0.55s se milta hai)
      jump: new Clip('jump', [{ dur: 0.10 }, { dur: 0.25 }, { dur: 0.15 }], false),
      // attack: 3 frame, total 0.4s
      attack: new Clip('attack', [{ dur: 0.10 }, { dur: 0.12 }, { dur: 0.18 }], false)
    };
  }

  /**
   * State se clip chuno — ek jagah niyam.
   * @param {object} st {vx, onGround, attacking}
   */
  function clipFor(st) {
    if (st.attacking) return 'attack';
    if (!st.onGround) return 'jump';
    if (Math.abs(st.vx || 0) > 0.1) return 'walk';
    return 'idle';
  }

  const api = { Clip: Clip, Animator: Animator,
              playerClips: playerClips, clipFor: clipFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFAnim = api;

})(typeof window !== 'undefined' ? window : this);
