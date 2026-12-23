/**
 * spec.js — text se level banao.
 *
 *   forgeSpec("3 platform, 5 coin, 1 dushman, 40 chaudi")
 *   -> {width:40, platforms:[...], coins:[...], enemies:[...]}
 *
 * Deterministic: same text = same level. Isliye test ho sakta hai aur
 * "seed" se share kiya ja sakta hai.
 */
(function (root) {
  'use strict';

  /** Text se number nikalo — "5 coin" -> 5 */
  function num(text, word, dflt) {
    const re = new RegExp('(\\d+)\\s*' + word, 'i');
    const m = re.exec(text);
    return m ? parseInt(m[1], 10) : dflt;
  }

  /** Deterministic random — seed se */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /** Text ka hash — seed ke liye */
  function hash(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }

  /**
   * Text -> level spec.
   * @param {string} text  "3 platform 5 coin 1 dushman"
   * @param {number} seed  optional
   */
  function forgeSpec(text, seed) {
    text = String(text || '');
    var width = num(text, '(chaudi|wide|width)', 32);
    const height = 12;
    var nPlat = num(text, '(platform|parchi|chabutra)', 4);
    var nCoin = num(text, '(coin|sikka)', 8);
    var nEnemy = num(text, '(dushman|enemy|shatru)', 1);

    // hadd — level bekaar na ho
    width = Math.max(20, Math.min(200, width));
    nPlat = Math.max(1, Math.min(40, nPlat));
    nCoin = Math.max(0, Math.min(200, nCoin));
    nEnemy = Math.max(0, Math.min(30, nEnemy));

    const rnd = rng(seed !== undefined ? seed : hash(text));
    const grid = [];
    for (var r = 0; r < height; r++) {
      grid.push(new Array(width).fill('.'));
    }

    // zameen — neeche 2 row
    for (var c = 0; c < width; c++) {
      grid[height - 1][c] = '#';
      grid[height - 2][c] = '#';
    }
    // beech me ek khaai
    const gapStart = Math.floor(width * 0.55);
    const gapW = Math.max(2, Math.floor(width * 0.08));
    for (var gc = gapStart; gc < gapStart + gapW && gc < width - 1; gc++) {
      grid[height - 1][gc] = '.';
      grid[height - 2][gc] = '.';
    }

    // platform — hawa me
    var placed = 0, guard = 0;
    while (placed < nPlat && guard++ < 500) {
      const pw = 3 + Math.floor(rnd() * 4);
      const px = 3 + Math.floor(rnd() * (width - pw - 5));
      const py = 4 + Math.floor(rnd() * (height - 7));
      var clear = true;
      for (var i = 0; i < pw; i++) {
        if (grid[py][px + i] === '#') { clear = false; break; }
      }
      if (!clear) continue;
      for (var j = 0; j < pw; j++) grid[py][px + j] = '#';
      placed++;
    }

    // player — baayein, zameen par
    grid[height - 3][2] = 'P';

    // goal — daayein
    grid[height - 3][width - 3] = 'G';

    // coin — khaali jagah
    var coinN = 0; guard = 0;
    while (coinN < nCoin && guard++ < 2000) {
      const cx = 3 + Math.floor(rnd() * (width - 6));
      const cy = 1 + Math.floor(rnd() * (height - 4));
      if (grid[cy][cx] !== '.') continue;
      // zameen se chipka na ho — ek row upar khaali ho
      if (cy + 1 < height && grid[cy + 1][cx] === '.' && cy > height - 5) continue;
      grid[cy][cx] = 'o';
      coinN++;
    }

    // dushman — zameen par
    var enemyN = 0; guard = 0;
    while (enemyN < nEnemy && guard++ < 1000) {
      const ex = 6 + Math.floor(rnd() * (width - 12));
      if (ex < 1 || ex >= width - 1) continue;
      if (grid[height - 3][ex] !== '.') continue;
      if (grid[height - 2][ex] !== '#') continue;   // zameen chahiye
      grid[height - 3][ex] = 'E';
      enemyN++;
    }

    return {
      width: width, height: height,
      map: grid.map(function (r) { return r.join(''); }),
      counts: { platforms: placed, coins: coinN, enemies: enemyN },
      seed: seed !== undefined ? seed : hash(text),
      // HONESTY — output me hi status, sirf docs me nahi.
      // Idea ek starter se liya (integration_status: "starter_plan_only").
      status: 'playable_2d_platformer',
      limits: [
        '2D only — koi 3D nahi',
        'Dushman ka pathfinding nahi, seedha chalta hai',
        'Koi AI asset generation nahi — sab code se',
        'Level hand-tuned nahi, procedural hai'
      ]
    };
  }

  const api = { forgeSpec: forgeSpec, hash: hash, rng: rng, num: num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFSpec = api;

})(typeof window !== 'undefined' ? window : this);
