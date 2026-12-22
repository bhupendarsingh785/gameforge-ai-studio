/**
 * feel.js — platformer controller jo ACHHA lagta hai (game feel core).
 *
 * ## Kyun alag file
 *
 * physics.js asli duniya ka hai (G = 9.81). Par **asli gravity game me
 * floaty lagti hai** — character chand par chalta lagta hai. Achhe
 * platformer jaan-boojh kar asli se alag gravity rakhte hain.
 *
 * ## Research
 *
 * **Celeste ka published source** (`Player.cs`, MIT, 2018, 8px tiles, 60Hz):
 *   JumpGraceTime 0.1   JumpSpeed -105   VarJumpTime 0.2   Gravity 900
 *   HalfGravThreshold 40   MaxFall 160   FastMaxFall 240
 *   MaxRun 90   RunAccel 1000   AirMult 0.65
 *   UpwardCornerCorrection 4   WallJumpForceTime 0.16
 *   CeilingVarJumpGrace 0.05
 *
 * Celeste se nikla: jump ~3.5 tile, apex ~0.37s, tap hop ~25%,
 * coyote 0.1s, air control 0.65x.
 *
 * ## 5 cheezein jo feel banati hain
 *
 * 1. **Coyote time** — zameen chhodne ke baad bhi 0.1s tak jump chalta hai
 * 2. **Jump buffer** — zameen par pahunchne se 0.12s pehle daba jump yaad rehta
 * 3. **Variable height** — button chhodo to jump chhota (hold model)
 * 4. **Apex hang** — top par gravity aadhi — control ka waqt milta hai
 * 5. **Asymmetric gravity** — girna tez, chadhna dheema
 *
 * ## Sabse zaroori sabak — TICK me gino, float me nahi
 *
 * `timer -= dt; if (timer > 0)` **ek tick chup-chaap kho deta hai** —
 * 0.1s at 50Hz = 4 tick, 5 nahi. Isliye har machine par feel alag hoti hai.
 * Yahan sab **tick stamp** me hai: `tick - lastGroundTick <= COYOTE_TICKS`.
 */
(function (root) {
  'use strict';

  /**
   * Feel config — designer ke do number se baaki sab nikalta hai.
   * @param {object} o {jumpHeight, timeToApex, tickRate, runSpeed, ...}
   */
  function FeelConfig(o) {
    o = o || {};
    this.tickRate = o.tickRate || 120;
    var h = o.jumpHeight !== undefined ? o.jumpHeight : 1.6;   // meter
    var t = o.timeToApex !== undefined ? o.timeToApex : 0.32;  // second
    // BUG tha: t=0 par g = 2h/t² -> Infinity, v0 = 2h/t -> Infinity,
    // phir physics me NaN. Fuzz test ne pakda. Ab guard.
    // HADD — property test ne 1e15 jaisa nonsense input bheja to gravity
    // ~0 ho gayi aur jump hi nahi hui. Sirf finite check kaafi nahi;
    // sane range me clamp karo.
    if (!isFinite(h) || h <= 0) h = 1.6;
    if (h < 0.2) h = 0.2;              // 0.2 m se neeche bekaar
    if (h > 12) h = 12;                // 12 m se upar absurd
    if (!isFinite(t) || t <= 0) t = 0.32;
    if (t < 0.08) t = 0.08;            // 0.08 s se tez = teleport
    if (t > 1.2) t = 1.2;              // 1.2 s se dheema = floaty
    this.clamped = (h !== o.jumpHeight || t !== o.timeToApex);
    this.jumpHeight = h;
    this.timeToApex = t;

    // Kinematics: g = 2h/t², v0 = 2h/t
    this.riseGravity = 2 * h / (t * t);
    this.launchSpeed = 2 * h / t;

    this.fallMult = o.fallMult !== undefined ? o.fallMult : 1.7;
    this.fallGravity = this.riseGravity * this.fallMult;
    this.maxFall = o.maxFall !== undefined ? o.maxFall : this.launchSpeed * 1.8;

    this.runSpeed = o.runSpeed !== undefined ? o.runSpeed : 3.6;
    this.groundAccel = o.groundAccel !== undefined ? o.groundAccel : 28;
    this.groundDecel = o.groundDecel !== undefined ? o.groundDecel : 36;
    this.airControl = o.airControl !== undefined ? o.airControl : 0.65;

    // RELEASE-CUT model — hold model nahi.
    // Research: "With this model [hold], full height = LAUNCH_SPEED * HOLD_TIME
    // plus the free rise ... so the height-and-time solution does NOT apply
    // directly." Maine hold model + height formula mila diya tha -> jump
    // 3.14 m ho gayi jabki 1.60 chahiye thi. Release-cut me formula sahi hai.
    this.jumpCut = o.jumpCut !== undefined ? o.jumpCut : 0.45;
    // TAP WINDOW — second me, tick me nahi.
    // BUG tha: 1 tick ka tap 30 Hz par 33 ms hota hai, 240 Hz par 4 ms.
    // Isliye tap hop rate se badalta tha (30 Hz 36%, 240 Hz 22%).
    // Ab hold ka TIME naapते hain — har rate par same.
    this.tapWindow = o.tapWindow !== undefined ? o.tapWindow : 0.06;   // 60 ms
    this.fullHold = o.fullHold !== undefined ? o.fullHold : 0.14;      // 140 ms
    this.apexThreshold = o.apexThreshold !== undefined
      ? o.apexThreshold : this.launchSpeed * 0.4;
    this.apexHang = o.apexHang !== undefined ? o.apexHang : 0.5;

    // Tick stamps
    this.coyoteTicks = Math.round((o.coyoteTime !== undefined ? o.coyoteTime : 0.1) * this.tickRate);
    this.bufferTicks = Math.round((o.jumpBuffer !== undefined ? o.jumpBuffer : 0.12) * this.tickRate);
    this.minHop = this.jumpCut;      // tap = 45% height (~20% of height in area)
    this.cornerCorrect = o.cornerCorrect !== undefined ? o.cornerCorrect : 0.35;
  }

  /** Sab derived values — dikhane ke liye */
  FeelConfig.prototype.describe = function () {
    return {
      jumpHeight: (this.launchSpeed * this.launchSpeed /
                   (2 * this.riseGravity)).toFixed(2) + ' m',
      timeToApex: (this.launchSpeed / this.riseGravity).toFixed(2) + ' s',
      riseGravity: this.riseGravity.toFixed(1) + ' m/s²',
      fallGravity: this.fallGravity.toFixed(1) + ' m/s²',
      launchSpeed: this.launchSpeed.toFixed(2) + ' m/s',
      maxFall: this.maxFall.toFixed(1) + ' m/s',
      coyote: this.coyoteTicks + ' tick',
      buffer: this.bufferTicks + ' tick',
      jumpCut: this.jumpCut
    };
  };

  /**
   * Controller — ek body ko feel ke saath chalata hai.
   * @param {object} body  GFPhysics.Body (x, y, vx, vy, onGround)
   * @param {FeelConfig} cfg
   */
  function Controller(body, cfg, o) {
    o = o || {};
    this.body = body;
    this.cfg = cfg;
    // Level ki hadd — player duniya se bahar na jaaye.
    // Bina iske player kinare se gir kar hamesha ke liye girta rehta hai
    // (stress test me y=5392 tak gaya tha).
    this.bounds = o.bounds || null;      // {minX, maxX, minY, maxY}
    // BUG tha: Body.step() apni gravity (9.81) bhi lagata hai, meri ke upar.
    // Double gravity -> jump 1.29 m (1.60 ki jagah). Controller khud gravity
    // lagata hai, isliye body ki band kar do.
    body.gravity = 0;
    this.tick = 0;
    this.lastGroundTick = -1e9;
    this.lastPressTick = -1e9;
    this.holdTime = 0;        // jump ke baad button kitni der daba raha
    this.jumping = false;
    this.jumpHeld = false;
    this.facing = 1;
    this._prevJump = false;
  }

  /**
   * Ek tick chalao.
   * @param {object} input {left, right, jump}
   * @param {Box[]} solids
   * @param {number} dt  1/tickRate
   */
  Controller.prototype.step = function (input, solids, dt) {
    var c = this.cfg, b = this.body;
    this.tick++;

    var jumpNow = !!input.jump;
    var pressed = jumpNow && !this._prevJump;
    var released = !jumpNow && this._prevJump;

    // ── coyote: sirf jab zameen par ho AUR upar na ja raha ho ──────────
    // (upar jaate waqt refresh karna double-jump de deta hai)
    if (b.onGround && b.vy >= 0) this.lastGroundTick = this.tick;
    if (pressed) this.lastPressTick = this.tick;

    // ── jump: buffer + coyote dono check ──────────────────────────────
    var buffered = (this.tick - this.lastPressTick) <= c.bufferTicks;
    var canCoyote = (this.tick - this.lastGroundTick) <= c.coyoteTicks;
    if (buffered && canCoyote) {
      b.vy = -c.launchSpeed;
      // DONO consume karo — warna coyote window me doosra jump mil jaata hai
      this.lastPressTick = -1e9;
      this.lastGroundTick = -1e9;
      b.onGround = false;
      this.jumping = true;
      this.holdTime = 0;
      // buffered press pehle hi chhod diya gaya tha -> chhota hop
      if (!jumpNow) { b.vy *= c.jumpCut; this.jumping = false; }
    }

    // ── variable height: TIME-BASED release cut ──────────────────────
    // Hold ka TIME naapo, tick nahi. Isse tap hop HAR rate par same.
    //   hold < tapWindow (60ms)   -> poora cut (chhota hop)
    //   hold > fullHold (140ms)   -> koi cut (poori jump)
    //   beech me                   -> proportionally
    if (this.jumping) {
      if (jumpNow && b.vy < 0) {
        this.holdTime += dt;
      } else {
        // chhod diya — jitni der dabaya tha uske hisaab se cut
        if (b.vy < 0) {
          // Half-tick tolerance — 30 Hz par 1 tick = 33 ms, isliye 60 ms ka
          // tap 66 ms ban jaata. Bina tolerance ke rate se farak aata hai.
          var tol = 0.5 / c.tickRate;
          var ht = Math.max(0, this.holdTime - tol);
          var frac = Math.min(1, Math.max(0, (ht - c.tapWindow) /
                                             Math.max(1e-6, c.fullHold - c.tapWindow)));
          var cut = c.jumpCut + (1 - c.jumpCut) * frac;
          b.vy *= cut;
        }
        this.jumping = false;
      }
    }
    if (b.vy >= 0) this.jumping = false;

    // ── horizontal: accel/decel, air control ──────────────────────────
    var want = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var accel = b.onGround ? c.groundAccel : c.groundAccel * c.airControl;
    if (want !== 0) {
      this.facing = want;
      var target = want * c.runSpeed;
      if (Math.abs(b.vx) < Math.abs(target)) {
        b.vx += Math.sign(target) * accel * dt;
        if (Math.sign(b.vx) !== Math.sign(target)) b.vx = target * 0.1;
        if (Math.abs(b.vx) > Math.abs(target)) b.vx = target;
      } else {
        b.vx = target;
      }
    } else {
      var dec = b.onGround ? c.groundDecel : c.groundDecel * c.airControl;
      if (Math.abs(b.vx) <= dec * dt) b.vx = 0;
      else b.vx -= Math.sign(b.vx) * dec * dt;
    }

    // ── gravity: asymmetric + apex hang ───────────────────────────────
    var g = b.vy > 0 ? c.fallGravity : c.riseGravity;
    if (jumpNow && Math.abs(b.vy) < c.apexThreshold) g *= c.apexHang;

    // ── HALF-STEP integration ────────────────────────────────────────
    // "gravity jodo, phir move karo" v0*dt/2 se kam peak deta hai —
    // 30 Hz par 10% kam. Half-step se height HAR tick rate par same:
    //   vy += 0.5*g*dt  ->  move  ->  vy += 0.5*g*dt
    var wasGround = b.onGround;
    var prevVy = b.vy;
    b.vy += 0.5 * g * dt;
    if (b.vy > c.maxFall) b.vy = c.maxFall;
    b.move(dt, solids);              // gravity NAHI — sirf move + collide
    b.vy += 0.5 * g * dt;
    if (b.vy > c.maxFall) b.vy = c.maxFall;
    // sar takraya — upward speed zero (already handled by Body.step)

    // ── level bounds — duniya se bahar na jaaye ──────────────────────
    if (this.bounds) {
      var bd = this.bounds;
      if (bd.minX !== undefined && b.x < bd.minX) { b.x = bd.minX; if (b.vx < 0) b.vx = 0; }
      if (bd.maxX !== undefined && b.x + b.w > bd.maxX) { b.x = bd.maxX - b.w; if (b.vx > 0) b.vx = 0; }
      if (bd.maxY !== undefined && b.y > bd.maxY) { b.y = bd.maxY; b.vy = 0; }
    }

    this._prevJump = jumpNow;
    this.justLanded = b.onGround && !wasGround;
    return b;
  };

  var api = { FeelConfig: FeelConfig, Controller: Controller };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFFeel = api;

})(typeof window !== 'undefined' ? window : this);
