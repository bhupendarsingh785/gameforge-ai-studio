/**
 * sprite.js — code se character aur prop banao, koi image nahi.
 *
 * Har sprite ek spec se banti hai:
 *   {body:"#e8b48a", shirt:"#2b6cb0", hair:"#2d1b12", h:1.7}
 * Isse hazaron character ban sakte hain, bina ek bhi PNG.
 *
 * Proportions insan ke asli naap se (human_data):
 *   total height 1.70 m
 *   head 1/7.5 of height = 0.227 m
 *   shoulder width 0.45 m
 *   leg 0.47 of height
 */
(function (root) {
  'use strict';

  var RATIO = {
    headH: 1 / 7.5,        // sir ki height, total ka
    legLen: 0.47,
    armLen: 0.42,
    shoulderW: 0.45 / 1.70 // shoulder width / height
  };

  var DEFAULT_SPEC = {
    body: '#e8b48a', shirt: '#2b6cb0', pants: '#2d3748', hair: '#2d1b12'
  };

  /**
   * Default insan — input ko SANITIZE karta hai.
   *
   * Property test ne pakda: `humanSpec({pants: 123})` number hi return kar
   * deta tha, aur `h: -10` bhi chala jaata tha. Canvas ko galat type se
   * silently bekaar drawing hoti hai — pata hi nahi chalta.
   */
  function humanSpec(o) {
    o = (o && typeof o === 'object') ? o : {};
    var out = {};
    for (var k in DEFAULT_SPEC) {
      var v = o[k];
      // sirf non-empty string colour
      out[k] = (typeof v === 'string' && v.trim()) ? v : DEFAULT_SPEC[k];
    }
    // height: finite aur sane range
    var h = o.h;
    out.h = (typeof h === 'number' && isFinite(h) && h >= 0.3 && h <= 4) ? h : 1.7;
    return out;
  }

  /**
   * Insan banao.
   * @param {CanvasRenderingContext2D} g
   * @param {object} s   spec
   * @param {number} px  pixels per meter
   * @param {number} x,y  screen position (top-left of bounding box)
   * @param {object} st  {facing, walkPhase, onGround, vy}
   */
  function drawHuman(g, s, px, x, y, st) {
    st = st || {};
    var H = s.h * px;                 // total height in pixels
    var headH = H * RATIO.headH;
    var headW = headH * 0.82;
    var bodyTop = y + headH;
    var bodyH = H * (1 - RATIO.headH - RATIO.legLen);
    var legH = H * RATIO.legLen;
    var cx = x + headW / 2;
    var face = st.facing || 1;

    // sir
    g.fillStyle = s.body;
    g.beginPath();
    g.ellipse(cx, y + headH / 2, headW / 2, headH / 2, 0, 0, Math.PI * 2);
    g.fill();

    // baal
    g.fillStyle = s.hair;
    g.beginPath();
    g.ellipse(cx, y + headH * 0.32, headW / 2 * 1.02, headH * 0.30,
              0, Math.PI, Math.PI * 2);
    g.fill();

    // aankh (facing ke hisaab se)
    g.fillStyle = '#1a202c';
    g.beginPath();
    g.arc(cx + face * headW * 0.16, y + headH * 0.55, headW * 0.07, 0, Math.PI * 2);
    g.fill();

    // dhad (shirt)
    g.fillStyle = s.shirt;
    var bw = headW * 1.55;
    g.fillRect(cx - bw / 2, bodyTop, bw, bodyH);

    // haath — chalte waqt hilte hain
    var swing = st.walkPhase ? Math.sin(st.walkPhase) * 0.35 : 0;
    var armLen = H * RATIO.armLen * 0.55;
    g.strokeStyle = s.shirt;
    g.lineWidth = headW * 0.28;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - bw / 2, bodyTop + bodyH * 0.15);
    g.lineTo(cx - bw / 2 - armLen * 0.3, bodyTop + bodyH * 0.15 + armLen + swing * armLen);
    g.moveTo(cx + bw / 2, bodyTop + bodyH * 0.15);
    g.lineTo(cx + bw / 2 + armLen * 0.3, bodyTop + bodyH * 0.15 + armLen - swing * armLen);
    g.stroke();

    // pair (pants)
    g.strokeStyle = s.pants;
    g.lineWidth = headW * 0.34;
    var legTop = bodyTop + bodyH;
    var legSwing = st.walkPhase ? Math.sin(st.walkPhase) * 0.30 : 0;
    g.beginPath();
    g.moveTo(cx - bw * 0.22, legTop);
    g.lineTo(cx - bw * 0.22 + legSwing * legH * 0.4, legTop + legH);
    g.moveTo(cx + bw * 0.22, legTop);
    g.lineTo(cx + bw * 0.22 - legSwing * legH * 0.4, legTop + legH);
    g.stroke();
  }

  /** Coin — sona, chalta hua */
  function drawCoin(g, px, x, y, phase) {
    var r = 0.16 * px;
    var sq = Math.abs(Math.cos(phase || 0));   // ghumta hua
    g.fillStyle = '#f6c90e';
    g.beginPath();
    g.ellipse(x + r, y + r, r * (0.35 + 0.65 * sq), r, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#b7791f';
    g.lineWidth = Math.max(1, r * 0.12);
    g.stroke();
  }

  /** Platform — zameen */
  function drawPlatform(g, px, b, top) {
    var x = b.x * px, y = b.y * px, w = b.w * px, h = b.h * px;
    g.fillStyle = top || '#4a5568';
    g.fillRect(x, y, w, Math.min(h, px * 0.18));
    g.fillStyle = '#2d3748';
    g.fillRect(x, y + Math.min(h, px * 0.18), w, Math.max(0, h - px * 0.18));
  }

  var api = { RATIO: RATIO, humanSpec: humanSpec, drawHuman: drawHuman,
              drawCoin: drawCoin, drawPlatform: drawPlatform };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFSprite = api;

})(typeof window !== 'undefined' ? window : this);
