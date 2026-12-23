/**
 * audio.js — WebAudio se sound, bina koi file.
 *
 * Kyun procedural: koi .mp3 nahi chahiye. Repo halka rehta hai, offline
 * chalta hai, aur har sound tune ho sakti hai. Game ke liye kaafi.
 *
 * Asli physics:
 *   - pitch (Hz) = frequency
 *   - A4 = 440 Hz
 *   - semitone ratio = 2^(1/12)
 */
(function (root) {
  'use strict';

  var ctx = null;

  function ensure() {
    if (ctx) return ctx;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  /** Note name se Hz — "A4" -> 440 */
  function noteHz(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) return 440;
    var base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
    if (m[2] === '#') base += 1;
    if (m[2] === 'b') base -= 1;
    const oct = parseInt(m[3], 10);
    const midi = (oct + 1) * 12 + base;      // C4 = 60
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Beep — ek note.
   * @param {object} o {note:"A4", dur:0.1, type:"square", vol:0.15, slide:0}
   */
  function beep(o) {
    var c = ensure();
    if (!c) return;
    o = o || {};
    const t = c.currentTime;
    var dur = o.dur || 0.1;
    const osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = o.type || 'square';
    const f = o.note ? noteHz(o.note) : (o.freq || 440);
    osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, f * o.slide), t + dur);
    // envelope — click nahi
    const vol = o.vol !== undefined ? o.vol : 0.15;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  /** Noise burst — dhamaka, landing, hit */
  function noise(o) {
    var c = ensure();
    if (!c) return;
    o = o || {};
    var dur = o.dur || 0.15;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) {
      // decay — shuru me tez, phir dheemi
      const env = Math.pow(1 - i / n, o.decay || 2);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    var gain = c.createGain();
    gain.gain.value = o.vol !== undefined ? o.vol : 0.2;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = o.cutoff || 1200;
    src.connect(filter); filter.connect(gain); gain.connect(c.destination);
    src.start();
  }

  /** Game ke bane hue sounds */
  const SFX = {
    jump:  function () { beep({ note: 'C5', dur: 0.09, type: 'square', vol: 0.10, slide: 1.5 }); },
    land:  function () { noise({ dur: 0.08, vol: 0.12, cutoff: 600 }); },
    coin:  function () { beep({ note: 'E6', dur: 0.06, type: 'sine', vol: 0.12 });
                         setTimeout(function () { beep({ note: 'A6', dur: 0.10, type: 'sine', vol: 0.12 }); }, 60); },
    hit:   function () { noise({ dur: 0.20, vol: 0.25, cutoff: 900, decay: 3 }); },
    win:   function () { ['C5','E5','G5','C6'].forEach(function (n, i) {
                          setTimeout(function () { beep({ note: n, dur: 0.14, type: 'triangle', vol: 0.13 }); }, i * 110);
                        }); },
    lose:  function () { ['G4','E4','C4'].forEach(function (n, i) {
                          setTimeout(function () { beep({ note: n, dur: 0.18, type: 'sawtooth', vol: 0.10 }); }, i * 140);
                        }); }
  };

  const api = { ensure: ensure, noteHz: noteHz, beep: beep, noise: noise, SFX: SFX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFAudio = api;

})(typeof window !== 'undefined' ? window : this);
