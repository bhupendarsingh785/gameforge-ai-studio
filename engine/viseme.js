/**
 * viseme.js — text se mouth shape (lip-sync).
 *
 * ## Kami jo thi
 *
 * Mera audio bhav deta hai (pitch, speed, emotion) par **mouth shape nahi**
 * nikalta. Robot ke lip-sync ke liye woh chahiye — warna awaaz aa rahi
 * hogi aur honth band.
 *
 * ## Research
 *
 * EveR-2 (KITECH 2008) — 8 mouth shape:
 *   `a, e, i, o, u, eo, consonant, firm-set`
 * ERICA — 500+ speech tags for paralinguistic info.
 *
 * ## Hindi varnamala
 *
 * **Svar (vowels) — 11:** अ आ इ ई उ ऊ ऋ ए ऐ ओ औ
 * **Vyanjan (consonants) — 33:** क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण
 *   त थ द ध न प फ ब भ म य र ल व श ष स ह
 *
 * Har svar ka apna mouth shape. Har vyanjan ka — khulna/bandh honth,
 * jeebh kahan. Isliye viseme **svar par** nirbhar karta hai, vyanjan
 * sirf shape badalta hai.
 *
 * ## Kyun akshar-count galat hai
 *
 * "नमस्ते" me 6 akshar hain par 4 viseme — kyunki "स्" me koi svar nahi
 * (halant). Isliye **Devanagari ko samajhna** padta hai, sirf count nahi.
 */
(function (root) {
  'use strict';

  // ── svar -> viseme ─────────────────────────────────────────────────
  // 8 shape (EveR-2 se), Hindi svar se mapped
  var SVAR = {
    'अ': 'a', 'आ': 'a', 'ऍ': 'e', 'ऎ': 'e',
    'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u',
    'ऋ': 'ri', 'ए': 'e', 'ऐ': 'e', 'ओ': 'o', 'औ': 'o',
    'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u',
    'ृ': 'ri', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o',
    'ं': 'n', 'ँ': 'n', 'ः': 'h'
  };

  // ── vyanjan -> viseme (base shape) ─────────────────────────────────
  var VYANJAN = {
    'क': 'ka', 'ख': 'ka', 'ग': 'ga', 'घ': 'ga', 'ङ': 'nga',
    'च': 'cha', 'छ': 'cha', 'ज': 'ja', 'झ': 'ja', 'ञ': 'nya',
    'ट': 'ta', 'ठ': 'ta', 'ड': 'da', 'ढ': 'da', 'ण': 'na',
    'त': 'ta', 'थ': 'ta', 'द': 'da', 'ध': 'da', 'न': 'na',
    'प': 'pa', 'फ': 'pa', 'ब': 'ba', 'भ': 'ba', 'म': 'ma',
    'य': 'ya', 'र': 'ra', 'ल': 'la', 'व': 'va',
    'श': 'sha', 'ष': 'sha', 'स': 'sa', 'ह': 'ha',
    'क़': 'ka', 'ख़': 'ka', 'ग़': 'ga', 'ज़': 'ja',
    'ड़': 'da', 'ढ़': 'da', 'फ़': 'pa', 'य़': 'ya',
    'ॉ': 'o', 'ॅ': 'e'
  };

  var HALANT = '्';
  var ANUSVARA = 'ं';

  /**
   * Text -> viseme sequence.
   *
   * @param {string} text   Devanagari ya roman
   * @param {number} msPer  har viseme kitne ms (default 120)
   * @returns {Array} [{viseme, char, start, dur}]
   */
  function fromText(text, msPer) {
    msPer = msPer || 120;
    if (!text) return [];
    var out = [];
    var i = 0;
    var t = 0;
    var chars = Array.from(text);      // grapheme-safe

    while (i < chars.length) {
      var ch = chars[i];

      if (ch === ' ' || ch === '\n' || ch === '\t') {
        out.push({ viseme: 'rest', char: ch, start: t, dur: msPer });
        t += msPer;
        i++;
        continue;
      }

      if (VYANJAN[ch]) {
        var base = VYANJAN[ch];
        // agla svar? to consonant+svar = ek viseme
        var next = chars[i + 1];
        if (next === HALANT) {
          // halant — koi svar nahi, sirf consonant shape
          out.push({ viseme: base, char: ch + next, start: t, dur: msPer * 0.6 });
          t += msPer * 0.6;
          i += 2;
          continue;
        }
        if (next && SVAR[next]) {
          // consonant + matra -> consonant shape with vowel
          out.push({ viseme: base, vowel: SVAR[next], char: ch + next,
                     start: t, dur: msPer });
          t += msPer;
          i += 2;
          continue;
        }
        if (next && (VYANJAN[next] || next === ANUSVARA)) {
          // conjunct — sirf pehla
          out.push({ viseme: base, char: ch, start: t, dur: msPer * 0.7 });
          t += msPer * 0.7;
          i++;
          continue;
        }
        out.push({ viseme: base, char: ch, start: t, dur: msPer });
        t += msPer;
        i++;
        continue;
      }

      if (SVAR[ch]) {
        out.push({ viseme: SVAR[ch], char: ch, start: t, dur: msPer });
        t += msPer;
        i++;
        continue;
      }

      // latin fallback
      var low = ch.toLowerCase();
      if (/[aeiou]/.test(low)) {
        out.push({ viseme: low, char: ch, start: t, dur: msPer });
      } else if (/[a-z]/.test(low)) {
        out.push({ viseme: 'consonant', char: ch, start: t, dur: msPer * 0.7 });
        t += msPer * 0.3;
      } else {
        out.push({ viseme: 'rest', char: ch, start: t, dur: msPer * 0.5 });
        t += msPer * 0.5;
        i++;
        continue;
      }
      t += msPer * (low && /[aeiou]/.test(low) ? 1 : 0.7);
      i++;
    }
    return out;
  }

  /**
   * Viseme -> mouth parameters (0-1).
   * Robot ke mouth DOF ke liye: height (jaw), width (lips), round.
   */
  var SHAPE = {
    a:   { open: 0.9, wide: 0.6, round: 0.2 },
    i:   { open: 0.3, wide: 1.0, round: 0.0 },
    u:   { open: 0.4, wide: 0.2, round: 1.0 },
    e:   { open: 0.6, wide: 0.8, round: 0.1 },
    o:   { open: 0.7, wide: 0.3, round: 0.9 },
    ri:  { open: 0.4, wide: 0.5, round: 0.4 },
    rest:{ open: 0.0, wide: 0.5, round: 0.1 },
    consonant: { open: 0.1, wide: 0.6, round: 0.1 }
  };

  // consonant shapes — honth kaise band hote hain
  var CONS = {
    pa: { open: 0.0, wide: 0.5, round: 0.0 },   // honth band
    ba: { open: 0.0, wide: 0.5, round: 0.0 },
    ma: { open: 0.0, wide: 0.5, round: 0.1 },
    ta: { open: 0.2, wide: 0.6, round: 0.1 },
    da: { open: 0.2, wide: 0.6, round: 0.1 },
    na: { open: 0.2, wide: 0.6, round: 0.1 },
    ka: { open: 0.3, wide: 0.5, round: 0.2 },
    ga: { open: 0.3, wide: 0.5, round: 0.2 },
    cha:{ open: 0.3, wide: 0.7, round: 0.1 },
    ja: { open: 0.3, wide: 0.7, round: 0.1 },
    sa: { open: 0.2, wide: 0.9, round: 0.0 },
    sha:{ open: 0.2, wide: 0.8, round: 0.3 },
    ha: { open: 0.5, wide: 0.7, round: 0.0 },
    ya: { open: 0.3, wide: 0.8, round: 0.0 },
    ra: { open: 0.3, wide: 0.6, round: 0.3 },
    la: { open: 0.4, wide: 0.6, round: 0.1 },
    va: { open: 0.2, wide: 0.4, round: 0.5 },
    nga:{ open: 0.3, wide: 0.4, round: 0.3 },
    nya:{ open: 0.3, wide: 0.7, round: 0.1 }
  };

  /** Viseme ka mouth shape (0-1). */
  function shape(viseme, vowel) {
    if (vowel && SHAPE[vowel]) {
      var c = CONS[viseme] || SHAPE.consonant;
      var v = SHAPE[vowel];
      // consonant se vowel ki taraf — aadha-aadha
      return { open: (c.open + v.open) / 2,
               wide: (c.wide + v.wide) / 2,
               round: (c.round + v.round) / 2 };
    }
    return CONS[viseme] || SHAPE[viseme] || SHAPE.consonant;
  }

  var api = { fromText: fromText, shape: shape, SVAR: SVAR, VYANJAN: VYANJAN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFViseme = api;

})(typeof window !== 'undefined' ? window : this);
