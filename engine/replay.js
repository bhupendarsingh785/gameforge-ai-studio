/**
 * replay.js — deterministic replay.
 *
 * Kyun: bug aaya to "kaise hua" pata karna. Replay se same input dobara
 * chala kar bug pakad sakte hain. Aur test me bhi kaam aata hai.
 *
 * Kaise: har frame ka input record karo (RLE — same input ko compress).
 * Physics deterministic hai (fixed timestep), isliye replay exact milega.
 */
(function (root) {
  'use strict';

  function Recorder() {
    this.frames = [];
    this.seed = 0;
    this._last = null;
    this._run = 0;
  }

  /** Ek frame ka input. Same input ko RLE se compress karta hai. */
  Recorder.prototype.record = function (input) {
    var sig = (input.left ? 1 : 0) | (input.right ? 2 : 0) | (input.jump ? 4 : 0);
    if (this._last === sig) {
      this._run++;
    } else {
      if (this._last !== null) this.frames.push([this._last, this._run]);
      this._last = sig;
      this._run = 1;
    }
  };

  Recorder.prototype.finish = function () {
    if (this._last !== null) this.frames.push([this._last, this._run]);
    return { seed: this.seed, frames: this.frames.slice() };
  };

  function Player(rec) {
    this.rec = rec;
    this.i = 0;
    this.n = 0;
  }

  /** Agla frame ka input — recorded se. */
  Player.prototype.next = function () {
    if (this.i >= this.rec.frames.length) {
      return { left: false, right: false, jump: false };
    }
    var f = this.rec.frames[this.i];
    var sig = f[0];
    var out = {
      left: !!(sig & 1),
      right: !!(sig & 2),
      jump: !!(sig & 4)
    };
    this.n++;
    if (this.n >= f[1]) { this.n = 0; this.i++; }
    return out;
  };

  Player.prototype.done = function () {
    return this.i >= this.rec.frames.length;
  };

  /** Replay ka size — RLE se kitna bacha */
  function stats(rec) {
    var raw = 0;
    for (var i = 0; i < rec.frames.length; i++) raw += rec.frames[i][1];
    return { rawFrames: raw, runs: rec.frames.length,
             ratio: raw ? (rec.frames.length / raw) : 0 };
  }

  var api = { Recorder: Recorder, Player: Player, stats: stats };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFReplay = api;

})(typeof window !== 'undefined' ? window : this);
